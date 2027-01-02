import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { BENCH_SLOTS, FORMATIONS } from '../data/formations';
import { appendFormerClubOnTransfer } from '../data/formerClubs';
import {
  assembleManagerEvent,
  COMMERCIAL_EVENT_MAX_PER_SEASON,
  resolveManagerEventChoice,
} from '../data/managerEvents';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAIT_LIST,
} from '../data/managerTraits';
import { mergePlayerStatsMaps } from '../engine/analyticsEngine';
import {
  adoptCanonicalPacePhysical,
  computePositionWeightedAttributeOvr,
  getPlayerAttributes,
  rebaseAttributesToOvr,
  resolveAttrPac,
} from '../engine/attributeEngine';
import {
  applyAwakeningToPlayer,
  dropForeignAwakeningFromUserPlayer,
  AWAKENING_MAX_VALID_PER_TEAM,
  filterAwakenedMapToSeason,
  inferAwakeningSeasonFromSnapshots,
  isAwakeningRecordFromSeason,
  evaluatePostMatchAwakening,
  isEligibleForFocusedDevelopment,
  isForeignAwakeningRecord,
  isValidAwakeningRecord,
  stripAwakeningForOtherClub,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
} from '../engine/awakeningEngine';
import { mergeGrowthLogs, stampAwakeningGrowthLog } from '../engine/growthLogEngine';
import { computeGlobalSeasonAwards, computeSeasonAwards } from '../engine/awardsEngine';
import {
  computeCashLegendChanceBonus,
  computeInSeasonMatchCashBonusM,
  computePlayerDraftCostM,
  createDefaultSeasonBudgetState,
  deductTransferCash,
  getWinterFfpPolicy,
  UNCAPPED_BUDGET_M,
} from '../engine/budgetEngine';
import {
  createTierOpeningBudgetState,
  getTierDraftCapM,
  isClubTier,
  isTierRankingEligible,
} from '../engine/clubTierEngine';
import type { ClubTier } from '../types/clubBusiness';
import {
  clubBusinessReducer,
  createSeasonBusinessState,
  syncClubBusiness,
  type ClubBusinessAction,
} from './clubBusinessReducer';
import {
  calculateChemistry,
  calculateTeamRatings,
  REGULAR_TRANSFER_ADAPTATION_MATCHES,
  UCL_TRANSFER_ADAPTATION_MATCHES,
} from '../engine/chemistryEngine';
import { generateSoloSeasonTeamStory } from '../engine/teamStoryEngine';
import {
  applyClubhouseDrillResult,
  applyClubhouseEncouragement,
  normalizeClubhouseState,
  type ClubhouseDrillCompletionPayload,
} from '../engine/clubhouseMapEngine';
import {
  applyConditionToPlayers,
  type InjuryCover,
  clampMorale,
  commitAiClubPostMatchConditions,
  compactConditionMapForStorage,
  createDefaultManagerEventsState,
  isPlayerUnavailable,
  coverUnavailableStarters,
  listMatchFitPlayers,
  prepareAiClubLineupForMatch,
  resolveAutoReturnInjuredStarters,
  updateSquadConditionsAfterMatch,
} from '../engine/conditionEngine';
import {
  advanceCupStage,
  checkCupStageTrigger,
  createDomesticCupState,
  CUP_STAGE_LABELS,
  CUP_STAGE_ORDER,
  cupNodeToFixture,
  didUserWinCup,
  findUserCupMatch,
} from '../engine/cupEngine';
import { didWorldRostersChange } from '../engine/globalPlayerUniqueness';
import { buildSafeOpponentLiveRoster } from '../engine/opponentMatchdayRoster';
import {
  resolveActiveBlockingModal,
  type ActiveBlockingModalKey,
  type BlockingModalLocalFlags,
} from '../engine/blockingModalGate';
import {
  ACTIVE_PLAYERS,
  buildAiClubSquad16,
  getLeagueById,
  getWeakestClub,
  isStoryEraClubId,
  isStoryEraPlayerId,
  LEGEND_PLAYERS,
  pickReplacementForAiClub,
  sanitizeAiClubRoster,
} from '../engine/dataLoader';
import {
  DEFAULT_ROULETTE_LEGEND_RATE,
  spinClubRoulette,
} from '../engine/draftEngine';
import {
  archiveDynastyRun,
  wasLastLegacyWriteSaved,
  archiveSeasonToHallOfFame,
  buildCompactMatchHistory,
  computeSeasonScore,
  computeUserSeasonManagerRating,
  deleteDynastyArchiveEntry,
  deleteHallOfFameEntry,
  evaluateAchievements,
  generateSeasonRunId,
  isEligibleForAutoHofInduction,
  isFullFiveLeagueDraftPool,
  loadLegacyState,
  recordDreamMatchResult,
  recordSeasonInCareerProfile,
  unlockAchievementsInStorage,
  saveMasteryState,
} from '../engine/legacyEngine';
import {
  advanceMastery,
  applyCupRunToFacts,
  equipMasteryLook,
  reconcileMasteryFromLegacy,
  type MasteryCupRun,
  type MasteryEquipAction,
} from '../engine/masteryEngine';
import { masteryForOutfit } from '../data/masteryCodex';
import { createEmptyMasteryState } from '../engine/masteryState';
import { recordMinigameGoalAndCheckAchievement } from '../engine/titleMinigameStorage';
import {
  adjustAiClubRatingsForRosterChange,
  optimizeBestLineup,
  optimizeCurrentStartersForFormation,
  remapStartersForFormation,
  reoptimizeAiClubRoster,
} from '../engine/lineupOptimizer';
import type { LineupConstraintOptions } from '../engine/lineupOptimizer';
import {
  backupUnreadableSave,
  consumeBootToTitleFlag,
  isSaveWriteHeld,
  markLastActiveSlot,
  readCareerInMatch,
  readLastActiveSlot,
  GAME_STORAGE_KEY,
} from './saveRecovery';
import { dropCutOffResult, dropWatchedHalf, keepCutOffResult, readCutOffResult, readWatchedHalf } from './watchedHalf';
import {
  resimulateRemainingExtraTime,
  resimulateRemainingFirstHalf,
  resimulateRemainingSecondHalf,
  simulateExtraTimeAndPenalties,
  simulateExtraTimeFirstHalf,
  settleExtraTimeAfterPlay,
  simulateExtraTimeSecondHalfAndPenalties,
  simulateFirstHalf,
  simulateMatch,
  simulateSecondHalf,
  USER_CLUB_ID,
} from '../engine/matchEngine';
import {
  advanceOtherLeaguesToProgress,
  buildFiveLeagueUclQualifiers,
  createOtherLeaguesState,
  syncTransferToOtherLeagues,
} from '../engine/otherLeaguesEngine';
import { openRoundStory, printPhoneNews } from '../engine/roundStoryEngine';
import {
  buildPhase2HandoffState,
  clearPhase2Handoff,
} from '../engine/phase2Bridge';
import { evaluatePositionFit } from '../engine/positionEngine';
import {
  computePostMatchRoleGrowth,
  getPlayerAssignedRoleKeyStats,
} from '../engine/roleDevelopmentEngine';
import {
  recordDynastyNarrative,
  sanitizeAlumni,
  sanitizeNewsDeck,
  sanitizeRivalryState,
} from '../engine/rivalryEngine';
import { generateDoubleRoundRobin } from '../engine/scheduleEngine';
import {
  createInitialStaffCoachState,
  evaluateStaffCoachEffect,
  rollMidSeasonStaffCoachOffers,
} from '../engine/staffCoachEngine';
import {
  allMatchEvents,
  collectMatchInterventions,
  computeInterventionImpacts,
  diffTouchlineInterventions,
} from '../engine/interventionImpactEngine';
import {
  appendTacticSegment,
  appendTouchlineSegment,
  captureLineupStaminaSnapshot,
  MAX_MATCH_SUBS,
} from '../engine/staminaEngine';
import {
  applyRoundResults,
  createInitialPlayerStatsMap,
  createInitialStandings,
  getUserRank,
  readLeagueRankMove,
  mergeRegisteredCompetitions,
  normalizeLegacyPlayerStatsMap,
  sortStandings,
  synthesizeClubStintsFromEntry,
} from '../engine/standingsEngine';
import {
  createInitialTacticalAdaptationState,
  pickAutoVariedTactic,
  recordMatchTacticalAdaptation,
} from '../engine/tacticalAdaptationEngine';
import { evaluateTeamTacticalProfile } from '../engine/unifiedTacticsEngine';
import { adaptLiveRoleFamiliarity, resolveManagerCommandProfile } from '../engine/managerCommandEngine';
import { createLiveMatchSeed, createMatchRng } from '../engine/matchSeed';
import {
  analyzeClubPositionNeeds,
  buildTransferClubSquad,
  computePlayerMarketValueM,
  checkTransferWindowTrigger,
  createClosedTransferState,
  createOpenTransferState,
  evaluateShockBargainStatus,
  evaluateTradePackage,
  generateIncomingTradeOffers,
  getSingleWinterTransferWindows,
  rollTransferHijackingEvent,
  selectAutoFillerPlayers,
  spinTransferClubs,
} from '../engine/transferEngine';
import {
  generateWindowNfsMap,
  generateWinterMarketSpecials,
  isPlayerMarkedNfs,
  rollRealisticHijackBid,
} from '../engine/cashTransferEngine';
import {
  rebuildUserDeparturesFromLegacySave,
  syncUserDepartures,
} from '../engine/userDepartureEngine';
import { recordSeasonTransfers } from '../engine/seasonTransferLog';
import {
  buildReleaseMessage,
  dedupeRosterPools,
  executeUserAcquireFromAiClub,
  executeUserReleaseToFa,
  executeUserSellToAiClub,
  executeUserSignFromFreeAgentPool,
  normalizeAllBig5ClubsTo16,
  normalizeSquadTo16,
  settleQuarantinedFreeAgents,
  validateMarketCloseGate,
} from '../engine/rosterIntegrity';
import {
  ensureFaDramaShockSchedule,
  executeAlwaysFaSigning,
  processFaDramaShockRoundEvents,
  syncOrRotateAlwaysFaMarket,
} from '../engine/alwaysFaMarketEngine';
import {
  collectGlobalBlockedYouthNames,
  evaluateHomegrownYouthMatchExp,
  evaluateMidseasonAcademyGrowth,
  executeAcademyYouthCallUp,
  filterInSeasonAcademyEvents,
  generateOpeningAcademyYouth,
  isHomegrownYouthPlayer,
  mergeUsedYouthNames,
  normalizeAcademyGrowthEvent,
  normalizeHomegrownYouthPlayer,
  normalizeYouthMatchGrowthEvent,
} from '../engine/youthAcademyEngine';
import {
  applyPotmHotStreakToPlayers,
  decrementPotmHotStreaks,
  evaluateMonthlyAwards,
  isMonthlyAwardRound,
} from '../engine/monthlyAwardsEngine';
import {
  evaluateBigMatchSpotlight,
  recordCompletedSpotlightMatch,
  shouldBlockSkipForSpotlight,
} from '../engine/bigMatchSpotlightEngine';
import type {
  BigMatchSpotlightInfo,
  MonthlyAwardsState,
  PreMatchGambitId,
} from '../types/game';
import {
  computeUclNewsStep,
  isRoundNewsWritten,
  createInitialNewsFeedState,
  formatUclNewsRoundLabel,
  generateRoundNewsFeed,
  resolveNewsStakes,
} from '../engine/newsEngine';
import {
  appendSeasonOddsSnapshots,
  appendUclAndBallonDorOddsSnapshots,
  getUclOddsStepInfo,
  resolveOpeningExpectedRank,
} from '../engine/oddsEngine';
import { ensureUpcomingTransferHints } from '../engine/transferHintEngine';
import {
  getRivalBetrayalNewsKey,
  getWorldTransferNewsKey,
  markTransferNewsPublished,
} from '../engine/transferNewsTiming';
import {
  generateCupStageNewsFeed,
  mergeUsedNewsTemplateIds,
  reconstructPreRoundStandings,
} from '../engine/cupTitleRaceNews';
import {
  detectManagerMoments,
  findBenchedStar,
  findSquadCaptain,
  formatNextMatchLabel,
  INBOX_QUESTION_GAP,
  pickInboxEvent,
  pickMomentEvent,
  routeManagerEvent,
} from '../engine/managerMomentEngine';
import {
  addInboxQuestion,
  addMomentFollowUp,
  createInboxState,
  markInboxRead,
  rebuildInboxEvent,
  recordInboxAnswer,
  sanitizeInboxState,
  tickInbox,
} from '../engine/managerPhoneEngine';
import {
  isPhoneStory,
  noteRivalScene,
  pickRivalScene,
  quoteFromRivalScene,
  recordStoryAnswer,
  reputationMove,
  sendLastWord,
  sendPhoneStory,
  settlePledge,
  type PhoneStoryParams,
  sanitizePhoneNews,
} from '../engine/narrativePhoneEngine';
import type { PhoneStance } from '../data/phoneScripts';
import { markBusinessEventsRead, restoreUnreadFlags } from '../engine/clubBusinessEngine';
import type { ManagerInboxState } from '../types/managerPhone';
import type { ManagerMomentContext, NextFixtureContext } from '../types/managerMoment';
import {
  addPlayerToAiClubRoster,
  buildDynastyHallOfFameEntryFromState,
  createInitialDynastyState,
  deduplicateSeasonWorldRosters,
  handleEnterDynastyOffseason,
  handleOffseasonAttemptCashSigning,
  handleOffseasonAttemptSummerTrade,
  handleOffseasonDecideBigClubBid,
  handleOffseasonDirectCashBuy,
  handleOffseasonDirectCashSell,
  handleOffseasonMarkPlayerListed,
  handleOffseasonReleaseToFa,
  handleOffseasonSellListedPlayer,
  handleOffseasonSignFreeAgent,
  handleOffseasonDecideClassic,
  handleOffseasonDecideExpiringContract,
  handleOffseasonDecideYouth,
  handleOffseasonEmergencyFill,
  handleOffseasonResolveHijack,
  handleOffseasonSelectStaffCoach,
  handleOffseasonSetStep,
  handleOffseasonSignBosman,
  handleOffseasonSpinSummerClubs,
  handleOffseasonTriggerBuyout,
  handleStartNextDynastySeason,
  removePlayerFromSellingAiClub,
} from './dynastyReducerHelpers';
import {
  backfillDynastyPlayerLedger,
  reconcileDynastyLedgerWithCumulativeStats,
  syncDynastyLedgerOnStateTransition,
} from '../engine/dynastyHallOfFameEngine';
import {
  applyOffseasonDeltaToPlayer,
  executeMidSeasonWorldTransfers,
  getPlayerAge,
  rateOpeningClubsFromRosters,
} from '../engine/dynastyAgingEngine';
import {
  buildFormerUserPlayerRecord,
  computeSeasonMatchdayRevenue,
  isContractNewsRound,
  isRivalClub,
  isWorthyRivalBetrayal,
  settleExpiringContractIds,
} from '../engine/offseasonEngine';
import type {
  AiOffseasonTransferLog,
  CommercialDecisionLog,
  CommercialNewsCue,
  DepartedCorePlayerRecord,
  DynastyHallOfFameEntry,
  DynastySeasonNumber,
  GlobalDynastySubmitResult,
  OffseasonStep,
  RivalBetrayalTransferEvent,
} from '../types/dynasty';
import {
  advanceUclKnockoutLeg,
  advanceUclPlayoffToCompletion,
  createStoryUclR16State,
  createUclTournamentState,
  didUserWinUcl,
  findNextUserUclLeaguePhaseFixture,
  getUserKnockoutFixtureInfo,
  simulateUclLeaguePhaseRound,
  simulateUclLeaguePhaseToEnd,
  simulateUclToCompletion,
  UCL_EXTERNAL_TEAMS,
} from '../engine/uclEngine';
import { isTwoLegTieLevel } from '../engine/twoLegTieRules';
import {
  buildInitialStoryFocusedPlayerIds,
  clearActiveStorySave,
  evaluateStoryChecklist,
  hasActiveStorySave,
  hydrateStoryScenarioBundle,
  loadStoryCodex,
  recordStoryCompletionInCodex,
  rememberStoryEventIds,
  sanitizeStoryTacticId,
  STORY_ACTIVE_SAVE_KEY,
  writeStoryActiveSaveMeta,
  type HydratedStoryScenario,
  getTotalStoryStars,
} from '../engine/storyModeEngine';
import { getStoryScenarioMeta } from '../data/story/storyRegistry';
import { reportStoryModeEvent } from '../services/storyStatsService';
import type {
  StoryChecklistSummary,
  StoryCodexStorage,
  StoryModeRuntimeState,
  StoryScenarioDataBundle,
} from '../types/storyMode';
import type {
  ActiveManagerEvent,
  InjuryAlertItem,
  InjuryAutoReturnEntry,
  InjuryReturnNotification,
  ManagerEventResolution,
  ManagerEventsState,
  PlayerConditionMap,
} from '../types/condition';
import {
  DEFAULT_MANAGER_AVATAR,
  DEFAULT_MANAGER_NAME,
  type AwakeningAlertItem,
  type AwakeningPremonitionAlertItem,
  type AwakeningPremonitionRecord,
  type ChemistryResult,
  type FormationId,
  type GamePhase,
  type GameState,
  type ManagerAvatarConfig,
  type ManagerTraitId,
  type OtherLeagueSeasonState,
  type SeasonState,
  type SeasonStoryCrisisLog,
  type StaffCoachId,
  type TacticalAdaptationState,
  type TeamRatings,
  type TransferTargetPlayer,
  type UserClubProfile,
} from '../types/game';
import type { UclTournamentState } from '../types/ucl';
import { clearCupCodeFromUrl, readCupCodeFromSearch, type CupCode } from '../utils/cupLink';
import { josa } from '../utils/josa';
import { isReportForMatch } from '../utils/tacticsReportMatch';
import { starterAverageOvr } from '../utils/teamOvr';
import type {
  Club,
  LeagueId,
  LiveHalftimeState,
  LiveSubRecord,
  LiveTouchlineDirectives,
  MatchResult,
  PlayerSeasonStats,
  PlayerTransferRecord,
  TacticId,
} from '../types/league';
import {
  createDefaultPlayerTacticsConfig,
  MAX_INDIVIDUAL_ROLES,
  MAX_PROTECTED_PLAYERS,
  sanitizePlayerTactics,
  type FocalPointMode,
  type PlayerRoleId,
  type PlayerTacticsConfig,
  type SubstitutionPolicy,
  type TeamStyleAxisId,
  type TeamStyleTweaks,
} from '../types/tactics';
import {
  resolveTeamStyleStaminaMultFor,
  sanitizeTeamStyleTweaks,
  setTeamStyleAxisLevel,
} from '../engine/teamStyleEngine';
import {
  createInitialTrackers,
  type GlobalHofRankingEntry,
  type GlobalRankingSubmitResult,
  type GlobalTop15CelebrationPayload,
  type HallOfFameEntry,
  type LegacyStorageState,
  type SeasonAchievementTrackers,
} from '../types/legacy';
import type { MasteryId, MasteryStorageState } from '../types/mastery';
import { formatPlayerRecordName } from '../types/player';
import type { Player, PlayerAwakeningRecord, Position, RoleGrowableStatKey, SubPosition } from '../types/player';
import {
  hasCelebratedGlobalTop15,
  markGlobalTop15Celebrated,
  submitGlobalDynastyRanking,
  submitGlobalHofRanking,
} from '../services/globalRankingService';
import { extractRoomCodeFromUrl } from '../services/multiplayerService';
import { getAllMatchEvents, listSentOffPlayerIds, reconcileMatchCreditRatings } from '../engine/matchEventList';
import type { MatchCreditRosterEntry } from '../engine/matchEventList';
import { applyLiveHalfToHalftime, livePeriodMetricsOf } from '../engine/liveResolveMerge';
import { buildFocalTacticTrace } from '../engine/liveTacticTrace';
import type { LiveHalfOutcome } from '../engine/liveResolveMerge';
import {
  DEFAULT_USER_CLUB_PROFILE,
  hasSavedActiveUserProfile,
  loadActiveUserProfile,
  normalizeClubProfile,
  normalizeManagerAvatar,
  saveActiveUserProfile,
  saveClubPreset,
} from '../utils/clubPresets';


const DEFAULT_USER_CLUB: UserClubProfile = DEFAULT_USER_CLUB_PROFILE;

function hydrateWithPersistedProfile(base: GameState): GameState {
  const saved = loadActiveUserProfile();
  return {
    ...base,
    userClub: { ...saved.clubProfile },
    manager: {
      ...base.manager,
      name: saved.managerName,
      avatar: { ...saved.managerAvatar },
    },
  };
}

function createEmptyStarters(): (Player | null)[] {
  return Array.from({ length: 11 }, () => null);
}

function createEmptyBench(): (Player | null)[] {
  return Array.from({ length: 5 }, () => null);
}

function findNextEmptyDraftSlot(
  starters: (Player | null)[],
  bench: (Player | null)[],
): { currentSlotType: 'starter' | 'bench'; currentSlotIndex: number } | null {
  for (let i = 0; i < starters.length; i += 1) {
    if (!starters[i]) return { currentSlotType: 'starter', currentSlotIndex: i };
  }
  for (let i = 0; i < bench.length; i += 1) {
    if (!bench[i]) return { currentSlotType: 'bench', currentSlotIndex: i };
  }
  return null;
}

const ALL_LEAGUE_IDS: LeagueId[] = [
  'epl',
  'laliga',
  'seriea',
  'bundesliga',
  'ligue1',
];

/** v12.89 random commercial offers per season in a tier career (4 without a tier). */
const TIER_COMMERCIAL_EVENTS_PER_SEASON = 2;
/** Money-market offers have nothing to do with running a football club. */
const TIER_EXCLUDED_COMMERCIAL_IDS: readonly string[] = ['com_club_bond', 'com_data_startup'];

export function createInitialState(): GameState {
  return {
    phase: 'title',
    userClub: { ...DEFAULT_USER_CLUB },
    manager: {
      name: DEFAULT_MANAGER_NAME,
      avatar: { ...DEFAULT_MANAGER_AVATAR },
      traitId: null,
      rerollsRemaining: 2,
      hasSpun: false,
    },
    draftLeaguePool: [...ALL_LEAGUE_IDS],
    formation: '4-3-3',
    defaultTactic: 'possession',
    playerTactics: createDefaultPlayerTacticsConfig(),
    starters: createEmptyStarters(),
    bench: createEmptyBench(),
    draft: {
      currentSlotType: 'starter',
      currentSlotIndex: 0,
      hasSpun: false,
      reels: [],
      completed: false,
    },
    season: null,
    phase2Handoff: null,
  };
}

function getAllSquadIds(
  starters: (Player | null)[],
  bench: (Player | null)[],
): Set<string> {
  const ids = new Set<string>();
  for (const p of starters) if (p) ids.add(p.id);
  for (const p of bench) if (p) ids.add(p.id);
  return ids;
}

function buildUserClubEntry(
  profile: UserClubProfile,
  formation: FormationId,
  defaultTactic: TacticId,
  starters: Player[],
  ratings: TeamRatings,
): Club {
  const top3 = [...starters]
    .sort((a, b) => b.att - a.att)
    .slice(0, 3)
    .map((p) => p.name);

  return {
    id: USER_CLUB_ID,
    name: profile.name,
    shortName: profile.shortName,
    primaryColor: profile.primaryColor,
    secondaryColor: profile.secondaryColor,
    pattern: profile.pattern,
    formation,
    defaultTactic,
    att: ratings.att,
    mid: ratings.mid,
    def: ratings.def,
    topScorers: [
      top3[0] ?? '공격수 1',
      top3[1] ?? '공격수 2',
      top3[2] ?? '미드필더 1',
    ],
    isUser: true,
  };
}

function findNextOpponentInfo(
  season: SeasonState,
  competition: 'league' | 'cup' | 'ucl',
): NextFixtureContext | null {
  if (competition === 'ucl' && season.ucl && !season.ucl.completed) {
    const clubsById = Object.fromEntries(season.ucl.clubs.map((c) => [c.id, c]));
    if (season.ucl.stage === 'league_phase') {
      const fix = findNextUserUclLeaguePhaseFixture(season.ucl, USER_CLUB_ID);
      if (fix) {
        const oppId =
          fix.homeTeamId === USER_CLUB_ID ? fix.awayTeamId : fix.homeTeamId;
        const idx = season.ucl.standings.findIndex((r) => r.teamId === oppId);
        return {
          kind: 'ucl_league',
          opponentId: oppId,
          opponentName: clubsById[oppId]?.name ?? 'UCL 상대팀',
          opponentRank: idx === -1 ? null : idx + 1,
          isHome: fix.homeTeamId === USER_CLUB_ID,
          isLateRound: false,
          label: `UCL 리그 페이즈 ${fix.round}R`,
        };
      }
    } else {
      const ko = getUserKnockoutFixtureInfo(season.ucl, USER_CLUB_ID);
      if (ko) {
        const oppId =
          ko.fixture.homeTeamId === USER_CLUB_ID
            ? ko.fixture.awayTeamId
            : ko.fixture.homeTeamId;
        const isHome = ko.fixture.homeTeamId === USER_CLUB_ID;
        const isFinal = ko.tie.stage === 'final';
        // the first leg decides nothing yet; before the second one the aggregate says who has to score
        const leg = isFinal ? 'single' : ko.isDecider ? 'second' : 'first';
        const lead = (ko.aggHomeBeforeMatch ?? 0) - (ko.aggAwayBeforeMatch ?? 0);
        return {
          kind: 'ucl_knockout',
          opponentId: oppId,
          opponentName: clubsById[oppId]?.name ?? 'UCL 토너먼트 상대팀',
          // every side left in the knockout rounds is a strong one
          opponentRank: 3,
          isHome,
          isLateRound: ko.tie.stage === 'sf' || isFinal,
          isFinal,
          leg,
          ...(leg === 'second' ? { aggregateLead: isHome ? lead : -lead } : {}),
          label: ko.competitionLabel,
        };
      }
    }
  }

  // the cup stage this round opens is not marked as pending yet when the league match has only just ended
  const cupStage = season.cup?.pendingStage ?? checkCupStageTrigger(season.cup, season.currentRound);
  if (season.cup && cupStage) {
    const node = findUserCupMatch(season.cup, cupStage, USER_CLUB_ID);
    if (node) {
      const oppId =
        node.homeTeamId === USER_CLUB_ID ? node.awayTeamId : node.homeTeamId;
      const club = season.clubs.find((c) => c.id === oppId);
      const idx = season.standings.findIndex((r) => r.teamId === oppId);
      return {
        kind: 'cup',
        opponentId: oppId,
        opponentName: club?.name ?? '컵대회 상대팀',
        opponentRank: idx === -1 ? null : idx + 1,
        isHome: node.homeTeamId === USER_CLUB_ID,
        isLateRound: cupStage === 'sf' || cupStage === 'final',
        isFinal: cupStage === 'final',
        leg: 'single',
        label: `${season.cup.meta.koreanName} ${CUP_STAGE_LABELS[cupStage]}`,
      };
    }
  }

  const nextR = season.currentRound + 1;
  const nextFix = season.fixtures.find(
    (f) =>
      f.round === nextR &&
      !f.played &&
      (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
  );
  if (nextFix) {
    const oppId =
      nextFix.homeTeamId === USER_CLUB_ID ? nextFix.awayTeamId : nextFix.homeTeamId;
    const club = season.clubs.find((c) => c.id === oppId);
    const idx = season.standings.findIndex((r) => r.teamId === oppId);
    return {
      kind: 'league',
      opponentId: oppId,
      opponentName: club?.name ?? '다음 상대팀',
      opponentRank: idx === -1 ? null : idx + 1,
      isHome: nextFix.homeTeamId === USER_CLUB_ID,
      isLateRound: false,
      label: `리그 ${nextR}R`,
    };
  }

  return null;
}

/** v12.91 what the event rules need to know about the match just played and the one ahead. */
function buildManagerMomentContext(params: {
  season: SeasonState;
  competition: 'league' | 'cup' | 'ucl';
  round: number;
  match: MatchResult;
  outcome: 'W' | 'D' | 'L';
  isUserHome: boolean;
  eventsState: ManagerEventsState;
  isStoryMode: boolean;
}): ManagerMomentContext {
  const { season, competition, round, match, outcome, isUserHome, eventsState, isStoryMode } = params;
  const table = sortStandings(season.standings);
  const userIdx = table.findIndex((r) => r.teamId === USER_CLUB_ID);
  const user = table[userIdx];
  const points = user?.points ?? 0;
  const league = getLeagueById(season.leagueId);
  const uclSpots = Math.min(4, league?.uclSpots ?? 4);
  const dropSpots = league?.relegationSpots ?? 3;
  const uclRival = table[userIdx < uclSpots ? uclSpots : uclSpots - 1];
  const dropRival = table[userIdx >= table.length - dropSpots ? table.length - dropSpots - 1 : table.length - dropSpots];
  const userGoals = isUserHome ? match.homeGoals : match.awayGoals;
  const oppGoals = isUserHome ? match.awayGoals : match.homeGoals;
  const oppId = isUserHome ? match.awayTeamId : match.homeTeamId;

  // an upset needs a table that already means something, and both clubs in it
  let opponentRankGap: number | null = null;
  if (competition !== 'ucl' && (user?.played ?? 0) >= 6) {
    const before =
      competition === 'league' ? reconstructPreRoundStandings(table, season.fixtures, round) : table;
    const mine = before.findIndex((r) => r.teamId === USER_CLUB_ID);
    const theirs = before.findIndex((r) => r.teamId === oppId);
    if (mine >= 0 && theirs >= 0) opponentRankGap = mine - theirs;
  }

  const firstGoal = getAllMatchEvents(match).find((e) => e.type === 'goal');
  return {
    competition,
    round: competition === 'league' ? round : season.currentRound,
    totalRounds: season.totalRounds,
    leagueSize: table.length,
    outcome,
    userGoals,
    oppGoals,
    userXg: isUserHome ? match.homeXg : match.awayXg,
    decidedOnPenalties: Boolean(match.extraTime?.penalties),
    comeback: outcome === 'W' && userGoals > oppGoals && Boolean(firstGoal && firstGoal.teamId !== USER_CLUB_ID),
    wasHome: isUserHome,
    ...(competition !== 'league' && /(^|\s)결승/.test(match.competitionLabel ?? '') ? { wasNeutral: true } : {}),
    opponentRankGap,
    userRank: Math.max(1, userIdx + 1),
    pointsBehindLeader: Math.max(0, (table[0]?.points ?? points) - points),
    ...(userIdx === 0 && table[1] ? { leadOverSecond: points - table[1].points } : {}),
    pointsAboveUclLine: uclRival ? points - uclRival.points : 99,
    pointsAboveDrop: dropRival ? points - dropRival.points : 99,
    winStreak: eventsState.recentWinStreak,
    lossStreak: eventsState.recentLossStreak,
    cleanSheetStreak: eventsState.recentCleanSheetStreak,
    unbeatenStreak: eventsState.recentUnbeatenStreak,
    next: findNextOpponentInfo(season, competition),
    isStoryMode,
    ...(!isStoryMode && (season.seasonNumber ?? 1) >= 3 ? { isLastSeason: true } : {}),
  };
}

function computeUserChemAndRatings(params: {
  formation: FormationId;
  starters: (Player | null)[];
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  season?: SeasonState | null;
  /** v12.41: the user's club name (no fake same-club lines for signings / academy graduates). */
  userClubName?: string | null;
}) {
  const staffCoachId = params.season?.staffCoach?.hiredCoachId ?? null;
  const ffpChemPenalty = params.season?.budgetState?.chemPenalty ?? 0;
  const adaptationMatches = params.season?.playerAdaptationMatches;
  const chem = calculateChemistry(
    params.formation,
    params.starters,
    params.tactic,
    params.managerTraitId,
    undefined,
    { staffCoachId, ffpChemPenalty, adaptationMatches, userClubName: params.userClubName ?? null },
  );
  const ratings = calculateTeamRatings(
    params.formation,
    params.starters,
    chem.total,
    params.managerTraitId,
    chem.slotSynergies,
    params.tactic,
    staffCoachId,
  );
  return { chem, ratings, staffCoachId };
}

/**
 * v10.3.0: Shared helper for recording a player transfer inside a competition stats map
 * while strictly separating per-club stints and competition trophy registration.
 */
function retagPlayerStatsOnTransfer(
  sourceMap: Record<string, PlayerSeasonStats>,
  player: Player,
  toClubId: string,
  toClubName: string,
  isToUser: boolean,
  registerCompetitions: ('league' | 'cup' | 'ucl')[],
): Record<string, PlayerSeasonStats> {
  const mapCompetition = registerCompetitions[0] ?? 'league';
  const existing = sourceMap[player.id];
  return applyPlayerTransferToStatsEntry({
    sourceMap,
    player,
    toClub: {
      id: toClubId,
      name: toClubName,
      shortName: toClubName.slice(0, 3).toUpperCase(),
      primaryColor: '#10b981',
      secondaryColor: '#0f172a',
    },
    isToUser,
    record: {
      fromClubId: existing?.teamId ?? 'prev',
      fromClubName: existing?.teamName ?? player.club,
      toClubId,
      toClubName,
      round: 0,
      competition: mapCompetition === 'ucl' ? 'ucl' : 'league',
      type: 'transfer',
      windowLabel: '겨울 이적시장',
    },
    mapCompetition,
    registerCompetitions,
  });
}

function applyPlayerTransferToStatsEntry(params: {
  sourceMap: Record<string, PlayerSeasonStats>;
  player: Player;
  toClub: {
    id: string;
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
  };
  isToUser: boolean;
  record: PlayerTransferRecord;
  mapCompetition: 'league' | 'cup' | 'ucl';
  registerCompetitions: ('league' | 'cup' | 'ucl')[];
  seedFromStats?: PlayerSeasonStats | null;
}): Record<string, PlayerSeasonStats> {
  const {
    sourceMap,
    player,
    toClub,
    isToUser,
    record,
    mapCompetition,
    registerCompetitions,
    seedFromStats,
  } = params;

  const nextMap = { ...sourceMap };
  const existing =
    nextMap[player.id] ??
    nextMap[`user::${player.id}`] ??
    seedFromStats ??
    null;
  delete nextMap[`user::${player.id}`];

  const newClubReg: Record<string, ('league' | 'cup' | 'ucl')[]> =
    registerCompetitions.length > 0
      ? { [toClub.id]: [...registerCompetitions] }
      : {};

  if (existing) {
    const prevHist = existing.transferHistory ?? [];
    const preservedStints = existing.clubStints
      ? { ...existing.clubStints }
      : existing.appearances > 0
        ? synthesizeClubStintsFromEntry(existing, mapCompetition)
        : undefined;
    const prevReg: Record<string, ('league' | 'cup' | 'ucl')[]> = existing.registeredCompetitionsByClub
      ? { ...existing.registeredCompetitionsByClub }
      : existing.appearances > 0
        ? { [existing.teamId]: [mapCompetition] }
        : {};
    const mergedReg = mergeRegisteredCompetitions(prevReg, newClubReg);

    nextMap[player.id] = {
      ...existing,
      teamId: toClub.id,
      teamName: toClub.name,
      teamShortName: toClub.shortName,
      teamPrimaryColor: toClub.primaryColor,
      teamSecondaryColor: toClub.secondaryColor,
      isUserTeam: isToUser,
      transferHistory: [...prevHist, record],
      ...(preservedStints ? { clubStints: preservedStints } : {}),
      ...(mergedReg ? { registeredCompetitionsByClub: mergedReg } : {}),
    };
  } else {
    nextMap[player.id] = {
      playerId: player.id,
      playerName: formatPlayerRecordName(player),
      teamId: toClub.id,
      teamName: toClub.name,
      teamShortName: toClub.shortName,
      teamPrimaryColor: toClub.primaryColor,
      teamSecondaryColor: toClub.secondaryColor,
      isUserTeam: isToUser,
      position: player.position,
      mainPositions: [...player.mainPositions],
      ovr: player.ovr,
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
      isLegend: player.isLegend,
      classicEra: player.classicEra,
      transferHistory: [record],
      ...(Object.keys(newClubReg).length > 0
        ? { registeredCompetitionsByClub: newClubReg }
        : {}),
    };
  }
  return nextMap;
}

/** v12.43.0: true when every growth-log entry in the patch is already on the player */
function growthLogCovers(
  own: Player['growthLog'],
  patch: Player['growthLog'],
): boolean {
  if (!patch || patch.length === 0) return true;
  if (!own || own.length === 0) return false;
  const ids = new Set(own.map((e) => e.id));
  return patch.every((e) => ids.has(e.id));
}

const FIELD_GROWTH_ATTR_KEYS = ['sho', 'pas', 'cro', 'dri', 'aer', 'def', 'pac', 'phy'] as const;

/** v12.53.0: a pre-split sheet has no `pac` — read it as its old one-number `phy` */
function readGrowthAttr(
  attrs: NonNullable<Player['attrs']>,
  k: (typeof FIELD_GROWTH_ATTR_KEYS)[number],
): number {
  return k === 'pac' ? resolveAttrPac(attrs) : attrs[k];
}
const GK_GROWTH_ATTR_KEYS = ['div', 'han', 'ref', 'kic', 'pos'] as const;

/**
 * v12.48.0: true when `own` already holds every sub-attribute of a growth patch at least as high.
 * Growth patches (youth match growth / role development) are snapshots taken after a match; a later
 * awakening, offseason step or another patch can only have raised the player since.
 */
function attrsCoverPatch(own: Player['attrs'], patch: Player['attrs']): boolean {
  if (!patch) return true;
  if (!own) return false;
  for (const k of FIELD_GROWTH_ATTR_KEYS) if (readGrowthAttr(own, k) < readGrowthAttr(patch, k)) return false;
  if (typeof patch.iq === 'number' && (own.iq ?? 0) < patch.iq) return false;
  if (patch.gk) {
    if (!own.gk) return false;
    for (const k of GK_GROWTH_ATTR_KEYS) if (own.gk[k] < patch.gk[k]) return false;
  }
  return true;
}

/** v12.48.0: per-stat max - a stale growth snapshot never takes a stat below what the player holds. */
function mergeAttrsKeepHigher(own: Player['attrs'], patch: Player['attrs']): Player['attrs'] {
  if (!patch) return own;
  if (!own) return { ...patch, ...(patch.gk ? { gk: { ...patch.gk } } : {}) };
  const next: NonNullable<Player['attrs']> = { ...own };
  for (const k of FIELD_GROWTH_ATTR_KEYS) next[k] = Math.max(readGrowthAttr(own, k), readGrowthAttr(patch, k));
  if (typeof patch.iq === 'number') next.iq = Math.max(own.iq ?? patch.iq, patch.iq);
  if (patch.gk) {
    const og = own.gk;
    next.gk = og
      ? {
          div: Math.max(og.div, patch.gk.div),
          han: Math.max(og.han, patch.gk.han),
          ref: Math.max(og.ref, patch.gk.ref),
          kic: Math.max(og.kic, patch.gk.kic),
          pos: Math.max(og.pos, patch.gk.pos),
        }
      : { ...patch.gk };
  }
  return next;
}

/** v12.48.0: structural equality for small plain records (role development state after a save/load). */
function sameJsonShape(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function applyAwakenedPlayersToSlots(
  slots: (Player | null)[],
  awakenedMap: Record<string, PlayerAwakeningRecord> | undefined,
): (Player | null)[] {
  if (!awakenedMap || Object.keys(awakenedMap).length === 0) return slots;
  let changed = false;
  const next = slots.map((p) => {
    if (!p) return null;
    const rec = awakenedMap[p.id];
    if (!rec || p.awakening || p.awakeningSpent) return p;
    changed = true;
    return stampAwakeningGrowthLog(applyAwakeningToPlayer(p, rec), rec.awakenedSeasonNumber ?? 1);
  });
  return changed ? next : slots;
}

function applyUserMatchEffects(
  players: Player[],
  conditionMap: PlayerConditionMap | undefined,
  teamMorale: number,
  monthlyAwards: MonthlyAwardsState | undefined,
): Player[] {
  const withCond = applyConditionToPlayers(players, conditionMap, teamMorale);
  return applyPotmHotStreakToPlayers(withCond, monthlyAwards);
}

interface MatchdaySide {
  starterSlots: (Player | null)[];
  benchSlots: (Player | null)[];
  starters: Player[];
  bench: Player[];
  /** the bench men who can come on */
  fitBench: Player[];
  covers: InjuryCover[];
  playerTactics: PlayerTacticsConfig | undefined;
}

/**
 * v12.91 one solo match's own lineup: whoever is out has a bench man in his slot (this match only) and is
 * never sent on from the bench. With everybody fit it is the saved eleven, bench and tactics as they are.
 */
function resolveMatchdaySide(params: {
  starters: (Player | null)[];
  bench: (Player | null)[];
  conditionMap: PlayerConditionMap | undefined;
  formation: FormationId;
  managerTraitId: ManagerTraitId | null;
  playerTactics?: PlayerTacticsConfig;
}): MatchdaySide {
  const lineup = coverUnavailableStarters(params);
  return {
    starterSlots: lineup.starters,
    benchSlots: lineup.bench,
    starters: lineup.starters.filter((p): p is Player => p !== null),
    bench: lineup.bench.filter((p): p is Player => p !== null),
    fitBench: listMatchFitPlayers(lineup.bench, params.conditionMap),
    covers: lineup.covers,
    playerTactics:
      lineup.covers.length > 0 && params.playerTactics
        ? sanitizePlayerTactics(params.playerTactics, lineup.starters, lineup.bench)
        : params.playerTactics,
  };
}

const INJURY_COVER_TOAST_LIMIT = 3;

/** v12.91 tells the manager who started for an injured man (one line per injured man, the newest match's). */
function noteInjuryCovers(
  season: SeasonState,
  covers: readonly InjuryCover[],
  formation: FormationId,
): SeasonState {
  if (covers.length === 0) return season;
  const slots = (FORMATIONS[formation] ?? FORMATIONS['4-3-3']).slots;
  const lines: InjuryReturnNotification[] = covers.map((c) => ({
    id: `cover_${c.outPlayer.id}`,
    kind: 'cover',
    playerId: c.outPlayer.id,
    playerName: c.outPlayer.name,
    slotLabel: slots[c.slotIndex]?.subPosition,
    coverName: c.inPlayer?.name ?? null,
    ...(c.suspended ? { suspended: true } : {}),
  }));
  const newIds = new Set(lines.map((l) => l.id));
  const kept = (season.injuryReturnToasts ?? []).filter((t) => !newIds.has(t.id));
  const returns = kept.filter((t) => t.kind !== 'cover');
  const olderCovers = kept.filter((t) => t.kind === 'cover');
  return {
    ...season,
    injuryReturnToasts: [...returns, ...[...olderCovers, ...lines].slice(-INJURY_COVER_TOAST_LIMIT)],
  };
}

function applyYouthMatchGrowthToSlots(
  slots: (Player | null)[],
  youthMap: SeasonState['youthMatchUpdatedById'],
): (Player | null)[] {
  if (!youthMap || Object.keys(youthMap).length === 0) return slots;
  let changed = false;
  const next = slots.map((p) => {
    if (!p) return null;
    const patch = youthMap[p.id];
    if (!patch) return p;
    const sameScout =
      (p.youthScout?.seniorMatchesScouted ?? 0) ===
        (patch.youthScout?.seniorMatchesScouted ?? 0) &&
      p.youthScout?.bias === patch.youthScout?.bias;
    // v12.48.0: "covers" instead of "equals" - an awakened / further-grown player is never rolled
    // back to the match-day snapshot (the old equality test re-applied the stale attrs every action)
    if (
      p.ovr >= patch.ovr &&
      p.att >= patch.att &&
      p.mid >= patch.mid &&
      p.def >= patch.def &&
      p.stamina >= patch.stamina &&
      p.youthMatchExp === patch.youthMatchExp &&
      p.youthInSeasonOvrGain === patch.youthInSeasonOvrGain &&
      sameScout &&
      attrsCoverPatch(p.attrs, patch.attrs) &&
      growthLogCovers(p.growthLog, patch.growthLog)
    ) {
      return p;
    }
    changed = true;
    const mergedLog = mergeGrowthLogs(p.growthLog, patch.growthLog);
    return {
      ...p,
      ovr: Math.max(p.ovr, patch.ovr),
      att: Math.max(p.att, patch.att),
      mid: Math.max(p.mid, patch.mid),
      def: Math.max(p.def, patch.def),
      stamina: Math.max(p.stamina, patch.stamina),
      attrs: mergeAttrsKeepHigher(p.attrs, patch.attrs),
      youthMatchExp: patch.youthMatchExp,
      youthInSeasonOvrGain: patch.youthInSeasonOvrGain,
      ...(patch.youthScout ? { youthScout: patch.youthScout } : {}),
      ...(mergedLog ? { growthLog: mergedLog } : {}),
    };
  });
  return changed ? next : slots;
}

function applyRoleDevUpdatesToSlots(
  slots: (Player | null)[],
  roleDevMap: SeasonState['roleDevUpdatedById'],
): (Player | null)[] {
  if (!roleDevMap || Object.keys(roleDevMap).length === 0) return slots;
  let changed = false;
  const next = slots.map((p) => {
    if (!p) return null;
    const patch = roleDevMap[p.id];
    if (!patch) return p;
    // v12.48.0: structural / "covers" checks - reference equality made every action re-apply the
    // match-day attrs over an awakening or later growth (and rebuilt the slots on every dispatch)
    const sameRoleDev = sameJsonShape(p.roleDev, patch.roleDev);
    const samePlaystyles = patch.playstyles.every((ps) => p.playstyles.includes(ps));
    if (
      sameRoleDev &&
      samePlaystyles &&
      attrsCoverPatch(p.attrs, patch.attrs) &&
      p.ovr >= patch.ovr &&
      p.att >= patch.att &&
      p.mid >= patch.mid &&
      p.def >= patch.def &&
      growthLogCovers(p.growthLog, patch.growthLog)
    ) {
      return p;
    }
    changed = true;
    const mergedLog = mergeGrowthLogs(p.growthLog, patch.growthLog);
    return {
      ...p,
      ovr: Math.max(p.ovr, patch.ovr),
      att: Math.max(p.att, patch.att),
      mid: Math.max(p.mid, patch.mid),
      def: Math.max(p.def, patch.def),
      attrs: mergeAttrsKeepHigher(p.attrs, patch.attrs),
      playstyles: samePlaystyles ? p.playstyles : [...patch.playstyles],
      roleDev: patch.roleDev,
      ...(mergedLog ? { growthLog: mergedLog } : {}),
    };
  });
  return changed ? next : slots;
}

interface PostUserMatchUpdateResult {
  playerConditions: PlayerConditionMap;
  managerEvents: ManagerEventsState;
  managerInbox?: ManagerInboxState;
  pendingInjuryAlerts: InjuryAlertItem[];
  tacticalAdaptation: TacticalAdaptationState;
  awakenedPlayers: Record<string, PlayerAwakeningRecord>;
  pendingAwakeningAlerts: AwakeningAlertItem[];
  focusedDevelopmentPlayerIds: string[];
  awakeningProgressByPlayerId: Record<string, number>;
  awakeningPremonitions: Record<string, AwakeningPremonitionRecord>;
  pendingPremonitionAlerts: AwakeningPremonitionAlertItem[];
  playerAdaptationMatches: Record<string, number>;
  storyCrisisLog: SeasonStoryCrisisLog;
  commercialEventsTriggeredCount: number;
  matchesSinceLastCommercialEvent: number;
  matchCashBonusM?: number;
  youthMatchGrowthEvents?: import('../types/game').YouthMatchGrowthEvent[];
  youthMatchUpdatedById?: SeasonState['youthMatchUpdatedById'];
  roleFamiliarity?: import('../types/tactics').RoleFamiliarityMap;
  roleDevUpdatedById?: SeasonState['roleDevUpdatedById'];
  lastPostMatchTacticsReport?: import('../types/tactics').PostMatchTacticsGrowthReport | null;
  newRolePlaystyleUnlocks?: import('../types/tactics').PostMatchPlaystyleUnlockItem[];
  rolePlaystyleUnlockNewsCues?: import('../types/game').RecentMarketNewsCue[];
  monthlyAwards?: MonthlyAwardsState;
  extraNewsCues?: import('../types/game').RecentMarketNewsCue[];
}

function mergePostMatchUpdatesToSeason(
  season: SeasonState,
  postCond: PostUserMatchUpdateResult,
): SeasonState {
  const cashBonus = Math.max(0, Math.round(postCond.matchCashBonusM ?? 0));
  const nextBudget =
    cashBonus > 0 && season.budgetState
      ? {
          ...season.budgetState,
          transferCashM: season.budgetState.transferCashM + cashBonus,
          inSeasonMatchRevenueM:
            (season.budgetState.inSeasonMatchRevenueM ?? 0) + cashBonus,
        }
      : season.budgetState;

  const newYouthEvents = postCond.youthMatchGrowthEvents ?? [];
  const prevYouthEvents = season.youthMatchGrowthEvents ?? [];
  const mergedYouthEvents =
    newYouthEvents.length > 0
      ? [
          ...newYouthEvents.filter(
            (ev) => !prevYouthEvents.some((p) => p.id === ev.id),
          ),
          ...prevYouthEvents,
        ].slice(0, 24)
      : prevYouthEvents;

  const prevCues = season.recentMarketNewsCues ?? [];
  const youthNewsCues: import('../types/game').RecentMarketNewsCue[] =
    newYouthEvents.map((ev) => ({
      id: ev.id,
      kind: 'youth_match_growth' as const,
      round: ev.round,
      playerId: ev.playerId,
      playerName: ev.playerName,
      position: ev.position,
      ovr: ev.newOvr,
      oldOvr: ev.oldOvr,
    }));
  const incomingCues = [
    ...(postCond.extraNewsCues ?? []),
    ...(postCond.rolePlaystyleUnlockNewsCues ?? []),
    ...youthNewsCues,
  ];
  const mergedCues =
    incomingCues.length > 0
      ? [
          ...incomingCues.filter((c) => !prevCues.some((p) => p.id === c.id)),
          ...prevCues,
        ].slice(0, 12)
      : prevCues;

  const mergedYouthUpdatedById = postCond.youthMatchUpdatedById
    ? {
        ...season.youthMatchUpdatedById,
        ...postCond.youthMatchUpdatedById,
      }
    : season.youthMatchUpdatedById;

  const mergedRoleDevUpdatedById = postCond.roleDevUpdatedById
    ? {
        ...season.roleDevUpdatedById,
        ...postCond.roleDevUpdatedById,
      }
    : season.roleDevUpdatedById;

  const prevPlaystyleToasts = season.pendingRolePlaystyleToasts ?? [];
  const incomingUnlocks = postCond.newRolePlaystyleUnlocks ?? [];
  const mergedPlaystyleToasts =
    incomingUnlocks.length > 0
      ? [
          ...incomingUnlocks.filter(
            (u) => !prevPlaystyleToasts.some((p) => p.id === u.id),
          ),
          ...prevPlaystyleToasts,
        ].slice(0, 6)
      : prevPlaystyleToasts;

  const tacticsReport = postCond.lastPostMatchTacticsReport ?? null;
  const attachReportToMatch = (m: MatchResult | null): MatchResult | null => {
    if (!m || !tacticsReport) return m;
    if (isReportForMatch(tacticsReport, m)) {
      return { ...m, tacticsGrowthReport: tacticsReport };
    }
    return m;
  };
  const nextLastUserMatch = attachReportToMatch(season.lastUserMatch);
  // v12.83.1 the UCL screen reads its own last match: give it the report as well
  const nextUcl =
    season.ucl && tacticsReport?.competition === 'ucl'
      ? (() => {
          const attached = attachReportToMatch(season.ucl.lastUserMatch);
          return attached === season.ucl.lastUserMatch
            ? season.ucl
            : { ...season.ucl, lastUserMatch: attached };
        })()
      : season.ucl;
  const attachToHistory = (list: MatchResult[]): MatchResult[] => {
    if (!tacticsReport || list.length === 0) return list;
    const lastIdx = list.length - 1;
    const updated = attachReportToMatch(list[lastIdx]);
    if (updated === list[lastIdx] || !updated) return list;
    const copy = [...list];
    copy[lastIdx] = updated;
    return copy;
  };

  return {
    ...season,
    ...(nextBudget ? { budgetState: nextBudget } : {}),
    lastUserMatch: nextLastUserMatch,
    ...(nextUcl !== season.ucl ? { ucl: nextUcl } : {}),
    userMatchHistory:
      tacticsReport?.competition === 'league'
        ? attachToHistory(season.userMatchHistory)
        : season.userMatchHistory,
    userCupMatchHistory:
      tacticsReport?.competition === 'cup'
        ? attachToHistory(season.userCupMatchHistory)
        : season.userCupMatchHistory,
    userUclMatchHistory:
      tacticsReport?.competition === 'ucl'
        ? attachToHistory(season.userUclMatchHistory)
        : season.userUclMatchHistory,
    playerConditions: postCond.playerConditions,
    managerEvents: postCond.managerEvents,
    ...(postCond.managerInbox ? { managerInbox: postCond.managerInbox } : {}),
    pendingInjuryAlerts: postCond.pendingInjuryAlerts,
    tacticalAdaptation: postCond.tacticalAdaptation,
    awakenedPlayers: postCond.awakenedPlayers,
    pendingAwakeningAlerts: postCond.pendingAwakeningAlerts,
    focusedDevelopmentPlayerIds: postCond.focusedDevelopmentPlayerIds,
    awakeningProgressByPlayerId: postCond.awakeningProgressByPlayerId,
    awakeningPremonitions: postCond.awakeningPremonitions,
    pendingPremonitionAlerts: postCond.pendingPremonitionAlerts,
    playerAdaptationMatches: postCond.playerAdaptationMatches,
    storyCrisisLog: postCond.storyCrisisLog,
    commercialEventsTriggeredCount: postCond.commercialEventsTriggeredCount,
    matchesSinceLastCommercialEvent: postCond.matchesSinceLastCommercialEvent,
    ...(mergedYouthEvents.length > 0 ? { youthMatchGrowthEvents: mergedYouthEvents } : {}),
    ...(mergedYouthUpdatedById ? { youthMatchUpdatedById: mergedYouthUpdatedById } : {}),
    ...(postCond.roleFamiliarity ? { roleFamiliarity: postCond.roleFamiliarity } : {}),
    ...(mergedRoleDevUpdatedById ? { roleDevUpdatedById: mergedRoleDevUpdatedById } : {}),
    ...(tacticsReport !== null ? { lastPostMatchTacticsReport: tacticsReport } : {}),
    ...(mergedPlaystyleToasts.length > 0
      ? { pendingRolePlaystyleToasts: mergedPlaystyleToasts }
      : {}),
    ...(postCond.monthlyAwards ? { monthlyAwards: postCond.monthlyAwards } : {}),
    ...(mergedCues !== prevCues ? { recentMarketNewsCues: mergedCues } : {}),
  };
}

function applyPostUserMatchConditionAndEvents(params: {
  season: SeasonState;
  workingConditions: PlayerConditionMap;
  formation: FormationId;
  tactic: TacticId;
  managerTraitId?: ManagerTraitId | null;
  starters: (Player | null)[];
  bench: (Player | null)[];
  /** v12.91 the manager's saved eleven, when a bench man covered in this match (`starters` = who played) */
  savedStarters?: (Player | null)[];
  userMatchResult: MatchResult | null;
  competition: 'league' | 'cup' | 'ucl';
  round?: number;
  isShortRest?: boolean;
  teamName?: string;
  managerName?: string;
  allowEventTrigger?: boolean;
  isStoryMode?: boolean;
  /** v13.1.0 the run so far: rivals, old pupils and reporters write about it on the phone */
  dynasty?: import('../types/dynasty').DynastyCareerState | null;
  isSmallClub?: boolean;
  dynastyUsedCommercialIds?: string[];
  liveSubs?: LiveSubRecord[];
  halftimeSubIds?: string[];
  playerTactics?: PlayerTacticsConfig | null;
  /** v12.78 a live match's touchline moments (the report's 터치라인 작전 성과) */
  interventionImpacts?: import('../types/tactics').InterventionImpactItem[];
  /** v12.82.0 the attacking focal point on the 2D pitch (the report's 내 전술 흔적) */
  tacticTrace?: import('../types/tactics').PostMatchTacticTrace | null;
}): PostUserMatchUpdateResult {
  const {
    season,
    workingConditions,
    formation,
    tactic,
    managerTraitId = null,
    starters,
    bench,
    savedStarters = starters,
    userMatchResult,
    competition,
    round,
    isShortRest = competition !== 'league',
    teamName = season.clubs.find((c) => c.id === USER_CLUB_ID)?.name ?? '내 팀',
    managerName = DEFAULT_MANAGER_NAME,
    allowEventTrigger = true,
    isStoryMode = false,
    dynasty = null,
    isSmallClub = false,
    dynastyUsedCommercialIds = [],
    liveSubs = [],
    halftimeSubIds = [],
    playerTactics = null,
    interventionImpacts = [],
    tacticTrace = null,
  } = params;

  const prevEvents = season.managerEvents ?? createDefaultManagerEventsState();
  const prevAlerts = season.pendingInjuryAlerts ?? [];
  const prevAdaptation =
    season.tacticalAdaptation ?? createInitialTacticalAdaptationState();
  const prevAwakened = season.awakenedPlayers ?? {};
  const prevAwakeningAlerts = season.pendingAwakeningAlerts ?? [];
  const prevFocusedIds = season.focusedDevelopmentPlayerIds ?? [];
  const prevAwakeningProgress = season.awakeningProgressByPlayerId ?? {};
  const prevPremonitions = season.awakeningPremonitions ?? {};
  const prevPremonitionAlerts = season.pendingPremonitionAlerts ?? [];
  const prevAdaptationMatches = season.playerAdaptationMatches ?? {};
  const prevCrisisLog: SeasonStoryCrisisLog = season.storyCrisisLog ?? {
    keyInjuries: [],
    tacticalCrises: [],
  };
  const filledStarters = starters.filter((p): p is Player => p !== null);
  const filledBench = bench.filter((p): p is Player => p !== null);
  const fullSquad = [...filledStarters, ...filledBench];

  if (!userMatchResult || fullSquad.length === 0) {
    return {
      playerConditions: workingConditions,
      managerEvents: prevEvents,
      pendingInjuryAlerts: prevAlerts,
      tacticalAdaptation: prevAdaptation,
      awakenedPlayers: prevAwakened,
      pendingAwakeningAlerts: prevAwakeningAlerts,
      focusedDevelopmentPlayerIds: prevFocusedIds,
      awakeningProgressByPlayerId: prevAwakeningProgress,
      awakeningPremonitions: prevPremonitions,
      pendingPremonitionAlerts: prevPremonitionAlerts,
      playerAdaptationMatches: prevAdaptationMatches,
      storyCrisisLog: prevCrisisLog,
      commercialEventsTriggeredCount: season.commercialEventsTriggeredCount ?? 0,
      matchesSinceLastCommercialEvent: season.matchesSinceLastCommercialEvent ?? 0,
    };
  }

  const isUserHome = userMatchResult.homeTeamId === USER_CLUB_ID;
  const userGoals = isUserHome
    ? userMatchResult.homeGoals
    : userMatchResult.awayGoals;
  const oppGoals = isUserHome
    ? userMatchResult.awayGoals
    : userMatchResult.homeGoals;
  const wentToEt = Boolean(userMatchResult.extraTime);
  const totalMatchMins = wentToEt ? 120 : 90;

  let outcome: 'W' | 'D' | 'L';
  if (userMatchResult.extraTime) {
    outcome =
      userMatchResult.extraTime.winnerTeamId === USER_CLUB_ID ? 'W' : 'L';
  } else if (userGoals > oppGoals) {
    outcome = 'W';
  } else if (userGoals < oppGoals) {
    outcome = 'L';
  } else {
    outcome = 'D';
  }

  // Track streaks
  const nextWinStreak = outcome === 'W' ? prevEvents.recentWinStreak + 1 : 0;
  const nextLossStreak = outcome === 'L' ? prevEvents.recentLossStreak + 1 : 0;
  const nextCleanSheetStreak =
    oppGoals === 0 ? prevEvents.recentCleanSheetStreak + 1 : 0;
  const nextUnbeatenStreak =
    outcome !== 'L' ? prevEvents.recentUnbeatenStreak + 1 : 0;

  // Build per-player minutes & subPositions
  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const starterIds = new Set<string>();
  const starterSlotIndexByPlayerId: Record<string, number> = {};
  const subPositionByPlayerId: Record<string, Player['mainPositions'][number]> = {};
  const minutesByPlayerId: Record<string, number> = {};

  starters.forEach((p, idx) => {
    if (!p) return;
    starterIds.add(p.id);
    starterSlotIndexByPlayerId[p.id] = idx;
    const slotSub = formCfg.slots[idx]?.subPosition;
    if (slotSub) subPositionByPlayerId[p.id] = slotSub;
    minutesByPlayerId[p.id] = totalMatchMins;
  });

  for (const p of filledBench) {
    minutesByPlayerId[p.id] = 0;
  }

  // Reflect live subs if recorded
  for (const subId of halftimeSubIds) {
    minutesByPlayerId[subId] = Math.max(45, totalMatchMins - 45);
  }
  for (const sub of liveSubs) {
    if (sub.outPlayerId) {
      minutesByPlayerId[sub.outPlayerId] = Math.min(
        totalMatchMins,
        Math.max(15, sub.minute),
      );
    }
    if (sub.inPlayerId) {
      minutesByPlayerId[sub.inPlayerId] = Math.max(
        10,
        totalMatchMins - sub.minute,
      );
    }
  }

  // Extract exact minutesPlayed, scorers, assisters, ratings, MOM from MatchPlayerRating & MatchEvent
  const goalScorerIds = new Set<string>();
  const assisterIds = new Set<string>();
  const goalsByPlayerId: Record<string, number> = {};
  const assistsByPlayerId: Record<string, number> = {};
  const ratingsByPlayerId: Record<string, number> = {};

  for (const pr of userMatchResult.playerRatings) {
    if (pr.teamId === USER_CLUB_ID) {
      ratingsByPlayerId[pr.playerId] = pr.rating;
      if (typeof pr.minutesPlayed === 'number' && pr.minutesPlayed > 0) {
        minutesByPlayerId[pr.playerId] = pr.minutesPlayed;
      }
      if (pr.goals > 0) {
        goalScorerIds.add(pr.playerId);
        goalsByPlayerId[pr.playerId] = Math.max(goalsByPlayerId[pr.playerId] ?? 0, pr.goals);
      }
      if (pr.assists > 0) {
        assisterIds.add(pr.playerId);
        assistsByPlayerId[pr.playerId] = Math.max(assistsByPlayerId[pr.playerId] ?? 0, pr.assists);
      }
    }
  }

  const eventGoalCounts: Record<string, number> = {};
  const eventAssistCounts: Record<string, number> = {};
  // v12.59.0 extra time once (it is already in `events`; older saves keep it in etEvents only)
  for (const ev of getAllMatchEvents(userMatchResult)) {
    if (ev.type === 'goal' && ev.teamId === USER_CLUB_ID) {
      if (ev.scorerId) {
        goalScorerIds.add(ev.scorerId);
        eventGoalCounts[ev.scorerId] = (eventGoalCounts[ev.scorerId] ?? 0) + 1;
      }
      if (ev.assistId) {
        assisterIds.add(ev.assistId);
        eventAssistCounts[ev.assistId] = (eventAssistCounts[ev.assistId] ?? 0) + 1;
      }
    }
  }
  for (const [pid, cnt] of Object.entries(eventGoalCounts)) {
    goalsByPlayerId[pid] = Math.max(goalsByPlayerId[pid] ?? 0, cnt);
  }
  for (const [pid, cnt] of Object.entries(eventAssistCounts)) {
    assistsByPlayerId[pid] = Math.max(assistsByPlayerId[pid] ?? 0, cnt);
  }

  const momPlayerId: string | null = userMatchResult.momPlayerId ?? null;

  const oppId = isUserHome
    ? userMatchResult.awayTeamId
    : userMatchResult.homeTeamId;
  const oppStandIdx = season.standings.findIndex((r) => r.teamId === oppId);
  const isBigMatch =
    competition !== 'league' || (oppStandIdx !== -1 && oppStandIdx < 4);
  const isStrongOpponent =
    competition !== 'league' || (oppStandIdx !== -1 && oppStandIdx < 6);

  const staffCoachId = season.staffCoach?.hiredCoachId ?? null;
  const staffEffect = evaluateStaffCoachEffect(staffCoachId, tactic);
  const extraLossMoraleDrop = season.budgetState?.extraLossMoraleDrop ?? 0;

  const userCondUpdate = updateSquadConditionsAfterMatch({
    squad: fullSquad,
    starterIds,
    minutesByPlayerId,
    subPositionByPlayerId,
    tactic,
    conditionMap: workingConditions,
    competition,
    round,
    isShortRest,
    outcome,
    goalDiff: userGoals - oppGoals,
    isBigMatch,
    momPlayerId,
    goalScorerIds,
    assisterIds,
    goalsByPlayerId,
    assistsByPlayerId,
    cleanSheet: oppGoals === 0,
    ratingsByPlayerId,
    teamWinStreak: nextWinStreak,
    teamLossStreak: nextLossStreak,
    trackUserAlerts: true,
    starterSlotIndexByPlayerId,
    extraLossMoraleDrop,
    moraleLossDefense: staffEffect.moraleLossDefense,
    sentOffIds: listSentOffPlayerIds(userMatchResult, USER_CLUB_ID),
  });

  const mergedConditions: PlayerConditionMap = {
    ...workingConditions,
    ...userCondUpdate.conditionMap,
  };

  let baseTeamMorale = prevEvents.teamMorale;
  if (baseTeamMorale >= 4 && userCondUpdate.teamMoraleDelta <= 0) {
    baseTeamMorale = 3;
  } else if (baseTeamMorale >= 2 && outcome !== 'W' && userCondUpdate.teamMoraleDelta <= 0) {
    baseTeamMorale -= 1;
  } else if (baseTeamMorale <= -4 && outcome === 'W' && userCondUpdate.teamMoraleDelta >= 0) {
    baseTeamMorale += 1;
  }
  const nextTeamMorale = clampMorale(
    baseTeamMorale + userCondUpdate.teamMoraleDelta,
  );
  // v12.91 a man who only covered for an injured starter is still a bench man to the injury window
  const newInjuryAlerts =
    savedStarters === starters
      ? userCondUpdate.newInjuries
      : userCondUpdate.newInjuries.map((alert) => {
          const slotIdx = savedStarters.findIndex((p) => p?.id === alert.playerId);
          return { ...alert, isStarter: slotIdx !== -1, starterSlotIndex: slotIdx === -1 ? null : slotIdx };
        });
  const nextPendingAlerts =
    newInjuryAlerts.length > 0 ? [...prevAlerts, ...newInjuryAlerts] : prevAlerts;

  // v9.0 Record Tactical Adaptation exposure & trigger non-spam warning popup on tier entry
  const matchRound = round ?? season.currentRound;
  const nextTacticalAdaptation = recordMatchTacticalAdaptation({
    prev: prevAdaptation,
    round: matchRound,
    competition,
    formation,
    tactic,
    staffCoachId,
    managerTraitId,
    focalPointPlayerId: playerTactics?.focalPoint?.playerId ?? null,
  });

  // v9.7 Record notable injuries & tactical counter crises for documentary season storytelling
  // v12.91.0 the match just played counts as missed for a player who was out before it and never came on
  // (the season story tells the matches he really sat out, not the diagnosis)
  let nextKeyInjuries = prevCrisisLog.keyInjuries;
  const latestInjuryIdx = new Map<string, number>();
  nextKeyInjuries.forEach((entry, idx) => latestInjuryIdx.set(entry.playerId, idx));
  if (
    nextKeyInjuries.some(
      (entry, idx) =>
        entry.actualMissed !== undefined &&
        latestInjuryIdx.get(entry.playerId) === idx &&
        workingConditions[entry.playerId]?.injury &&
        minutesByPlayerId[entry.playerId] === 0,
    )
  ) {
    nextKeyInjuries = nextKeyInjuries.map((entry, idx) =>
      entry.actualMissed !== undefined &&
      latestInjuryIdx.get(entry.playerId) === idx &&
      workingConditions[entry.playerId]?.injury &&
      minutesByPlayerId[entry.playerId] === 0
        ? { ...entry, actualMissed: entry.actualMissed + 1 }
        : entry,
    );
  }
  if (userCondUpdate.newInjuries.length > 0) {
    const appended = userCondUpdate.newInjuries
      .filter((a) => a.injury.initialMatches >= 2 || a.ovr >= 82)
      .map((a) => ({
        round: matchRound,
        competition,
        playerId: a.playerId,
        playerName: a.playerName,
        ovr: a.ovr,
        severity: a.injury.severity,
        matchesMissed: a.injury.initialMatches,
        actualMissed: 0,
      }));
    if (appended.length > 0) {
      nextKeyInjuries = [...nextKeyInjuries, ...appended].slice(-8);
    }
  }
  let nextTacticalCrises = prevCrisisLog.tacticalCrises;
  if (
    nextTacticalAdaptation.pendingAlert &&
    !prevAdaptation.pendingAlert &&
    nextTacticalAdaptation.pendingAlert.tier === 'danger'
  ) {
    nextTacticalCrises = [
      ...prevCrisisLog.tacticalCrises,
      {
        round: matchRound,
        competition,
        formation,
        tactic,
        exposureScore: nextTacticalAdaptation.pendingAlert.exposureScore,
      },
    ].slice(-4);
  }
  const nextStoryCrisisLog: SeasonStoryCrisisLog =
    nextKeyInjuries === prevCrisisLog.keyInjuries &&
    nextTacticalCrises === prevCrisisLog.tacticalCrises
      ? prevCrisisLog
      : {
          keyInjuries: nextKeyInjuries,
          tacticalCrises: nextTacticalCrises,
        };

  // v10.3.0: Decrement new-signing adaptation period only for players who actually played
  const nextAdaptationMatches: Record<string, number> = {};
  for (const [pid, remaining] of Object.entries(prevAdaptationMatches)) {
    if (remaining <= 0) continue;
    const played = (minutesByPlayerId[pid] ?? 0) > 0;
    const updated = played ? remaining - 1 : remaining;
    if (updated > 0) {
      nextAdaptationMatches[pid] = updated;
    }
  }

  // v10.3.0: Detect consecutive G+A from the user's immediately preceding match
  const hadPreviousMatchGaByPlayerId: Record<string, boolean> = {};
  const priorHistoryPool =
    competition === 'ucl'
      ? season.userUclMatchHistory
      : competition === 'cup'
        ? season.userCupMatchHistory
        : season.userMatchHistory;
  const fallbackPool = [
    ...season.userMatchHistory,
    ...season.userCupMatchHistory,
    ...season.userUclMatchHistory,
  ];
  const prevMatchCandidate =
    [...priorHistoryPool]
      .reverse()
      .find((m) => m.fixtureId !== userMatchResult.fixtureId) ??
    [...fallbackPool]
      .reverse()
      .find((m) => m.fixtureId !== userMatchResult.fixtureId);
  if (prevMatchCandidate) {
    for (const pr of prevMatchCandidate.playerRatings) {
      if (pr.teamId === USER_CLUB_ID && pr.goals + pr.assists > 0) {
        hadPreviousMatchGaByPlayerId[pr.playerId] = true;
      }
    }
  }

  // v9.0 / v10.3.0 Evaluate post-match Permanent Potential Awakening & Premonition
  let nextAwakenedPlayers = prevAwakened;
  let nextPendingAwakeningAlerts = prevAwakeningAlerts;
  let nextFocusedIds = prevFocusedIds;
  let nextPremonitions = prevPremonitions;
  let nextPendingPremonitionAlerts = prevPremonitionAlerts;

  const totalUserMatchesPlayed =
    season.userMatchHistory.length +
    season.userCupMatchHistory.length +
    season.userUclMatchHistory.length;
  const chemForAwakening = calculateChemistry(
    formation,
    starters,
    tactic,
    managerTraitId,
    undefined,
    {
      userClubName: teamName,
      staffCoachId,
      ffpChemPenalty: season.budgetState?.chemPenalty ?? 0,
      adaptationMatches: prevAdaptationMatches,
    },
  );
  // Combine League + Cup + UCL stats for user players so multi-competition heroics count toward sustained form
  const combinedAwakeningStats: Record<string, PlayerSeasonStats> = {
    ...season.allPlayerStats,
  };
  for (const p of fullSquad) {
    const lg = season.allPlayerStats[p.id];
    const cupSt = season.cupPlayerStats?.[p.id];
    const uclSt = season.uclPlayerStats?.[p.id];
    const parts = [lg, cupSt, uclSt].filter(
      (s): s is PlayerSeasonStats => Boolean(s && s.appearances > 0),
    );
    if (parts.length > 1) {
      const apps = parts.reduce((sum, s) => sum + s.appearances, 0);
      const rSum = parts.reduce((sum, s) => sum + s.ratingSum, 0);
      combinedAwakeningStats[p.id] = {
        ...parts[0],
        appearances: apps,
        starts: parts.reduce((sum, s) => sum + s.starts, 0),
        subAppearances: parts.reduce((sum, s) => sum + s.subAppearances, 0),
        minutesPlayed: parts.reduce((sum, s) => sum + (s.minutesPlayed ?? 0), 0),
        goals: parts.reduce((sum, s) => sum + s.goals, 0),
        assists: parts.reduce((sum, s) => sum + s.assists, 0),
        xgSum: parts.reduce((sum, s) => sum + s.xgSum, 0),
        cleanSheets: parts.reduce((sum, s) => sum + s.cleanSheets, 0),
        momCount: parts.reduce((sum, s) => sum + s.momCount, 0),
        ratingSum: rSum,
        avgRating: apps > 0 ? rSum / apps : 0,
      };
    } else if (parts.length === 1) {
      combinedAwakeningStats[p.id] = parts[0];
    }
  }
  const roleActivePlayerIds = new Set<string>();
  const roleKeyStatsByPlayerId: Record<
    string,
    readonly RoleGrowableStatKey[]
  > = {};
  if (playerTactics) {
    for (const r of playerTactics.individualRoles) {
      if (starterIds.has(r.playerId)) roleActivePlayerIds.add(r.playerId);
    }
    if (playerTactics.focalPoint && starterIds.has(playerTactics.focalPoint.playerId)) {
      roleActivePlayerIds.add(playerTactics.focalPoint.playerId);
    }
    for (const pid of roleActivePlayerIds) {
      const ks = getPlayerAssignedRoleKeyStats(playerTactics, pid);
      if (ks.length > 0) roleKeyStatsByPlayerId[pid] = ks;
    }
  }

  const awakeningResult = evaluatePostMatchAwakening({
    starters,
    bench,
    formation,
    matchPlayedNumber: totalUserMatchesPlayed,
    round: matchRound,
    competition,
    seasonNumber: season.seasonNumber ?? 1,
    ratingsByPlayerId,
    goalsByPlayerId,
    assistsByPlayerId,
    minutesByPlayerId,
    cleanSheet: oppGoals === 0,
    momPlayerId,
    isStrongOpponent,
    hadPreviousMatchGaByPlayerId,
    allPlayerStats: combinedAwakeningStats,
    slotSynergies: chemForAwakening.slotSynergies,
    conditionMap: mergedConditions,
    managerTraitId,
    staffCoachId,
    existingAwakenedPlayers: prevAwakened,
    storyFocusPlayerIds: season.storyFocusPlayerIds,
    focusedPlayerIds: prevFocusedIds,
    existingPremonitions: prevPremonitions,
    awakeningProgressByPlayerId: prevAwakeningProgress,
    ...(roleActivePlayerIds.size > 0 ? { roleActivePlayerIds } : {}),
  });

  const nextAwakeningProgress = {
    ...(awakeningResult.nextProgressByPlayerId ?? prevAwakeningProgress),
  };

  if (awakeningResult.newPremonition && awakeningResult.premonitionAlert) {
    nextPremonitions = {
      ...nextPremonitions,
      [awakeningResult.newPremonition.playerId]: awakeningResult.newPremonition,
    };
    nextPendingPremonitionAlerts = [
      ...nextPendingPremonitionAlerts,
      awakeningResult.premonitionAlert,
    ];
  }

  if (
    awakeningResult.triggered &&
    awakeningResult.awakenedPlayer &&
    awakeningResult.record &&
    awakeningResult.alert
  ) {
    const awakenedId = awakeningResult.awakenedPlayer.id;
    nextAwakenedPlayers = {
      ...prevAwakened,
      [awakenedId]: awakeningResult.record,
    };
    nextPendingAwakeningAlerts = [
      ...prevAwakeningAlerts,
      awakeningResult.alert,
    ];
    // Clear premonition & release focused-dev slot once awakened
    if (nextPremonitions[awakenedId]) {
      const cleanedPrem = { ...nextPremonitions };
      delete cleanedPrem[awakenedId];
      nextPremonitions = cleanedPrem;
    }
    // v12.91 the sign shown before the awakening is out of date the moment he awakens (same as multiplayer)
    nextPendingPremonitionAlerts = nextPendingPremonitionAlerts.filter((a) => a.playerId !== awakenedId);
    delete nextAwakeningProgress[awakenedId];
    if (nextFocusedIds.includes(awakenedId)) {
      nextFocusedIds = nextFocusedIds.filter((id) => id !== awakenedId);
    }
  }

  let nextEventsState: ManagerEventsState = {
    ...prevEvents,
    matchesSinceLastEvent: prevEvents.matchesSinceLastEvent + 1,
    teamMorale: nextTeamMorale,
    recentWinStreak: nextWinStreak,
    recentLossStreak: nextLossStreak,
    recentCleanSheetStreak: nextCleanSheetStreak,
    recentUnbeatenStreak: nextUnbeatenStreak,
  };

  let nextCommercialCount = season.commercialEventsTriggeredCount ?? 0;
  let nextMatchesSinceCommercial = (season.matchesSinceLastCommercialEvent ?? 0) + 1;
  // Double guard: NEVER allow commercial events in Story Mode (neither explicit flag nor Story budget/run markers)
  const isActuallyStoryMode =
    Boolean(isStoryMode) ||
    (season.budgetState?.capM ?? 0) >= 9000 ||
    Boolean(season.runId?.startsWith('story_') || season.runId?.startsWith('story-'));

  const lastOppId = isUserHome
    ? userMatchResult.awayTeamId
    : userMatchResult.homeTeamId;
  const lastOppClub =
    season.clubs.find((c) => c.id === lastOppId) ??
    season.ucl?.clubs.find((c) => c.id === lastOppId);

  const isAwardRoundNow =
    competition === 'league' &&
    !isActuallyStoryMode &&
    isMonthlyAwardRound(matchRound, season.totalRounds);

  // v12.91 only a match that matters opens a face-to-face scene; everything else waits on the phone.
  // The choice is seeded by the match itself, so a reload never rerolls it.
  const phoneAvailable = !isActuallyStoryMode;
  let nextInbox: ManagerInboxState | undefined = phoneAvailable
    ? tickInbox(season.managerInbox ?? createInboxState(), totalUserMatchesPlayed, mergedConditions)
    : undefined;
  // v13.1.0 what had been said to this opponent's manager is settled by this match, a skipped one too
  const kept = nextInbox
    ? settlePledge({
        inbox: nextInbox,
        match: userMatchResult,
        competition,
        outcome,
        seasonNumber: season.seasonNumber ?? 1,
        squad: fullSquad,
        conditions: mergedConditions,
        teamMorale: nextEventsState.teamMorale,
      })
    : null;
  if (kept) {
    nextInbox = kept.inbox;
    nextEventsState = { ...nextEventsState, teamMorale: kept.teamMorale };
  }
  if (allowEventTrigger && !nextEventsState.activeEvent) {
    const momentContext = buildManagerMomentContext({
      season,
      competition,
      round: matchRound,
      match: userMatchResult,
      outcome,
      isUserHome,
      eventsState: nextEventsState,
      isStoryMode: isActuallyStoryMode,
    });
    const squadView = {
      starters,
      bench,
      conditions: mergedConditions,
      ratings: ratingsByPlayerId,
      momPlayerId: momPlayerId ?? null,
      lastMatch: userMatchResult,
      userClubId: USER_CLUB_ID,
    };
    const eventSeed = `${teamName}|s${season.seasonNumber ?? 1}|${competition}|r${matchRound}|m${totalUserMatchesPlayed}`;
    // monthly awards and the medical / awakening windows speak first: no scene on top of them
    const screenIsFree =
      !isAwardRoundNow &&
      nextPendingAlerts.length === 0 &&
      nextPendingAwakeningAlerts.length === 0 &&
      nextPendingPremonitionAlerts.length === 0 &&
      !nextTacticalAdaptation.pendingAlert;
    const moments = screenIsFree
      ? detectManagerMoments(momentContext, { benchedStar: Boolean(findBenchedStar(squadView, 6)) })
      : [];
    const usedEventIds = nextEventsState.usedEventIds;
    // no match ahead: the competition is over for the club, and every text about what comes next is void
    const isFinalRound = (competition === 'league' && matchRound >= season.totalRounds) || momentContext.next === null;
    const routeOf = (wanted: typeof moments) =>
      routeManagerEvent({
        moments: wanted,
        matchesSincePopup: nextEventsState.matchesSinceLastEvent,
        popupsThisSeason: nextEventsState.popupsThisSeason ?? 0,
        matchesSinceQuestion: nextInbox?.matchesSinceQuestion ?? 0,
        isFinalRound,
        phoneAvailable,
      });
    const route = routeOf(moments);
    const story: PhoneStoryParams | null =
      nextInbox && dynasty
        ? {
            inbox: nextInbox,
            season,
            dynasty,
            match: userMatchResult,
            competition,
            round: matchRound,
            ...(competition === 'ucl' && season.ucl ? { roundLabel: formatUclNewsRoundLabel(season.ucl) } : {}),
            matchIndex: totalUserMatchesPlayed,
            outcome,
            context: momentContext,
            squad: fullSquad,
            conditions: mergedConditions,
            isSmallClub,
            teamName,
            managerName,
            isQuestionDue: route !== 'none' && nextInbox.matchesSinceQuestion >= INBOX_QUESTION_GAP,
            seed: eventSeed,
          }
        : null;
    // v13.1.0 the eve of a match against an old enemy is a moment too: same gap, same season cap
    const rivalScene = story && screenIsFree && routeOf(['knockout_eve']) === 'popup' ? pickRivalScene(story) : null;
    const scene = rivalScene
      ? { templateId: rivalScene.template.id, template: rivalScene.template, streak: 2, variantId: undefined, target: undefined }
      : route === 'popup'
        ? pickMomentEvent({
            moments,
            context: momentContext,
            view: squadView,
            usedEventIds,
            seenBeforeIds: nextEventsState.seenBeforeIds,
            seed: eventSeed,
          })
        : null;
    // beside a scene, and after the last match, only what was begun is finished
    const storyInbox = story ? (scene ? sendLastWord(story) : sendPhoneStory(story)) : null;
    if (scene) {
      if (storyInbox) nextInbox = storyInbox;
      if (nextInbox && rivalScene && momentContext.next?.opponentId) {
        nextInbox = noteRivalScene(nextInbox, scene.templateId, momentContext.next.opponentId, season.seasonNumber ?? 1);
      }
      nextEventsState = {
        ...nextEventsState,
        usedEventIds: [...usedEventIds, scene.templateId],
        matchesSinceLastEvent: 0,
        popupsThisSeason: (nextEventsState.popupsThisSeason ?? 0) + 1,
        activeEvent: {
          ...assembleManagerEvent({
            template: scene.template,
            variantId: scene.variantId,
            targetPlayer: scene.target,
            streak: scene.streak,
            starters,
            bench,
            conditionMap: mergedConditions,
            teamName,
            managerName,
            nextOpponentName: momentContext.next?.opponentName,
            nextMatchLabel: formatNextMatchLabel(momentContext.next),
            userRank: momentContext.userRank,
            isCupOrUclNext: momentContext.next?.kind === 'ucl_knockout' || momentContext.next?.isLateRound === true,
            lastMatch: userMatchResult,
            lastMatchOpponentName: lastOppClub?.name,
            lastMatchWasUserHome: isUserHome,
            ...(rivalScene ? { facts: rivalScene.facts } : {}),
          }),
          ...(rivalScene?.rivalBench ? { rivalBench: rivalScene.rivalBench } : {}),
        },
        lastResolution: null,
      };
    } else if (storyInbox) {
      nextInbox = storyInbox;
    } else if (nextInbox && route !== 'none' && nextInbox.matchesSinceQuestion >= INBOX_QUESTION_GAP) {
      const text = pickInboxEvent({
        context: momentContext,
        view: squadView,
        usedEventIds,
        seenBeforeIds: nextEventsState.seenBeforeIds,
        seed: eventSeed,
        commercial: {
          sentThisSeason: nextCommercialCount,
          maxPerSeason: season.clubBusiness ? TIER_COMMERCIAL_EVENTS_PER_SEASON : COMMERCIAL_EVENT_MAX_PER_SEASON,
          matchesSinceLast: nextMatchesSinceCommercial,
          excludedIds: season.clubBusiness ? TIER_EXCLUDED_COMMERCIAL_IDS : [],
          dynastyUsedIds: dynastyUsedCommercialIds,
          matchesPlayed: totalUserMatchesPlayed,
        },
      });
      if (text) {
        nextInbox = addInboxQuestion(nextInbox, {
          template: text.template,
          variantId: text.variantId,
          target: text.target,
          streak: text.streak,
          opponentName: momentContext.next?.opponentName ?? '다음 상대',
          rank: momentContext.userRank,
          captainName: findSquadCaptain(starters)?.name ?? null,
          captainId: findSquadCaptain(starters)?.id ?? null,
          coachId: season.staffCoach?.hiredCoachId ?? null,
          seasonNumber: season.seasonNumber ?? 1,
          round: matchRound,
          competition,
          ...(competition === 'ucl' && season.ucl ? { roundLabel: formatUclNewsRoundLabel(season.ucl) } : {}),
          matchIndex: totalUserMatchesPlayed,
        });
        nextEventsState = { ...nextEventsState, usedEventIds: [...usedEventIds, text.templateId] };
        if (text.template.category === 'commercial') {
          nextCommercialCount += 1;
          nextMatchesSinceCommercial = 0;
        }
      }
    }
  }

  const matchCashBonusM = computeInSeasonMatchCashBonusM({
    competition,
    won: outcome === 'W',
    drew: outcome === 'D',
    isHome: isUserHome,
    round: matchRound,
    totalRounds: season.totalRounds,
  });

  // v12.5.0: Guaranteed in-season real-match experience growth for 1st-team homegrown youth (independent of Awakening)
  const syncedStartersBase = applyRoleDevUpdatesToSlots(
    applyYouthMatchGrowthToSlots(starters, season.youthMatchUpdatedById),
    season.roleDevUpdatedById,
  );
  const syncedBenchBase = applyRoleDevUpdatesToSlots(
    applyYouthMatchGrowthToSlots(bench, season.youthMatchUpdatedById),
    season.roleDevUpdatedById,
  );
  const youthRes = evaluateHomegrownYouthMatchExp({
    starters: syncedStartersBase,
    bench: syncedBenchBase,
    starterIds,
    minutesByPlayerId,
    ratingsByPlayerId,
    goalsByPlayerId,
    assistsByPlayerId,
    round: matchRound,
    competition,
    seasonNumber: season.seasonNumber ?? 1,
    midSeasonRound:
      season.transferWindows?.[0] ?? Math.floor((season.totalRounds || 38) / 2),
    roleKeyStatsByPlayerId,
    matchIndex: totalUserMatchesPlayed,
  });
  let youthMatchUpdatedById: SeasonState['youthMatchUpdatedById'];
  if (youthRes.changed) {
    const map: NonNullable<SeasonState['youthMatchUpdatedById']> = {};
    for (const [pid, up] of Object.entries(youthRes.updatedPlayersById)) {
      map[pid] = {
        ovr: up.ovr,
        att: up.att,
        mid: up.mid,
        def: up.def,
        stamina: up.stamina,
        attrs: up.attrs,
        youthMatchExp: up.youthMatchExp,
        youthInSeasonOvrGain: up.youthInSeasonOvrGain,
        youthScout: up.youthScout,
        ...(up.growthLog ? { growthLog: up.growthLog } : {}),
      };
    }
    youthMatchUpdatedById = map;
  }

  // v12.14.0: Tactical role familiarity + age-open role-specialized growth + performance-gated playstyle unlocks
  const oppAvgOvr = lastOppClub
    ? (lastOppClub.att + lastOppClub.mid + lastOppClub.def) / 3
    : 80;
  const oppLeagueRank =
    competition === 'league'
      ? getUserRank(season.standings, lastOppId)
      : undefined;
  const roleGrowthRes = computePostMatchRoleGrowth({
    starters: youthRes.starters,
    bench: youthRes.bench,
    formation,
    tactic,
    managerTraitId,
    playerTactics,
    roleFamiliarity: season.roleFamiliarity,
    starterIds,
    minutesByPlayerId,
    ratingsByPlayerId,
    goalsByPlayerId,
    assistsByPlayerId,
    momPlayerId,
    cleanSheet: oppGoals === 0,
    round: matchRound,
    competition,
    opponentAvgOvr: oppAvgOvr,
    opponentRank: oppLeagueRank,
    seasonNumber: season.seasonNumber ?? 1,
    matchIndex: totalUserMatchesPlayed,
  });

  // Apply any high-pressure strain morale delta (-1) cleanly onto mergedConditions
  let finalConditions = kept?.conditions ?? mergedConditions;
  const moraleDeltas = Object.entries(roleGrowthRes.moraleDeltaByPlayerId);
  if (moraleDeltas.length > 0) {
    finalConditions = { ...finalConditions };
    for (const [pid, delta] of moraleDeltas) {
      if (!delta) continue;
      const cur = finalConditions[pid];
      if (cur) {
        finalConditions[pid] = {
          ...cur,
          morale: Math.max(-5, Math.min(5, cur.morale + delta)),
        };
      }
    }
  }

  let roleDevUpdatedById: SeasonState['roleDevUpdatedById'];
  if (roleGrowthRes.changed) {
    const rMap: NonNullable<SeasonState['roleDevUpdatedById']> = {};
    for (const [pid, up] of Object.entries(roleGrowthRes.updatedPlayersById)) {
      rMap[pid] = {
        ovr: up.ovr,
        att: up.att,
        mid: up.mid,
        def: up.def,
        attrs: up.attrs,
        playstyles: up.playstyles,
        roleDev: up.roleDev,
        ...(up.growthLog ? { growthLog: up.growthLog } : {}),
      };
    }
    roleDevUpdatedById = rMap;
  }

  const rolePlaystyleUnlockNewsCues: import('../types/game').RecentMarketNewsCue[] =
    roleGrowthRes.playstyleUnlocks.map((u) => {
      const targetP =
        roleGrowthRes.updatedPlayersById[u.playerId] ??
        fullSquad.find((p) => p.id === u.playerId);
      return {
        id: u.id,
        kind: 'role_playstyle_unlock' as const,
        round: matchRound,
        playerId: u.playerId,
        playerName: u.playerName,
        position: targetP?.position ?? 'MF',
        ovr: targetP?.ovr ?? 82,
        reason: u.playstyleName,
      };
    });

  // v12.15.0: Decrement active POTM hot streaks by 1 match, then evaluate 6-round Monthly POTM/MOTM (solo career/dynasty)
  const extraNewsCues: import('../types/game').RecentMarketNewsCue[] = [];
  // v12.91.0: the news shows the player's own position and OVR (it used to print 85 for everyone)
  const findNamedPlayer = (playerId: string): Player | undefined =>
    fullSquad.find((p) => p.id === playerId) ??
    Object.values(season.aiRosters)
      .flat()
      .find((p) => p.id === playerId);
  if (userMatchResult.spotlightOutcomeNote) {
    const spotlightMom = findNamedPlayer(userMatchResult.momPlayerId);
    extraNewsCues.push({
      id: `spotlight-${competition}-r${matchRound}-${lastOppId}`,
      kind: 'big_match_spotlight',
      round: matchRound,
      playerId: userMatchResult.momPlayerId,
      playerName: userMatchResult.momPlayerName,
      position: spotlightMom?.position ?? 'MF',
      ovr: spotlightMom?.ovr ?? 0,
      clubName: lastOppClub?.name,
      reason: userMatchResult.spotlightOutcomeNote,
    });
  }

  let nextMonthlyAwards = decrementPotmHotStreaks(season.monthlyAwards);
  if (isAwardRoundNow) {
    const awardRes = evaluateMonthlyAwards({
      prevState: nextMonthlyAwards,
      round: matchRound,
      totalRounds: season.totalRounds,
      allPlayerStats: season.allPlayerStats,
      standings: season.standings,
      clubs: season.clubs,
      userManagerName: managerName ?? '감독',
      userClubId: USER_CLUB_ID,
      suppressModal: !allowEventTrigger,
    });
    nextMonthlyAwards = awardRes.nextState;

    if (awardRes.award) {
      const potm = awardRes.award.potm;
      const motm = awardRes.award.motm;
      const potmStatSummary =
        potm.position === 'GK' || potm.position === 'DF'
          ? `${potm.intervalApps}경기 · 무실점 ${potm.intervalCleanSheets} · 평점 ${potm.intervalAvgRating.toFixed(2)}`
          : `${potm.intervalApps}경기 · ${potm.intervalGoals}골 ${potm.intervalAssists}도움 · 평점 ${potm.intervalAvgRating.toFixed(2)}`;
      extraNewsCues.push({
        id: `monthly-potm-r${matchRound}-${potm.playerId}`,
        kind: 'monthly_potm',
        round: matchRound,
        playerId: potm.playerId,
        playerName: potm.playerName,
        position: potm.position,
        ovr: findNamedPlayer(potm.playerId)?.ovr ?? 0,
        clubName: potm.teamName,
        reason: `${awardRes.award.monthLabel}: ${potm.playerName}(${potm.teamName}) ${potmStatSummary}`,
      });

      if (awardRes.grantUserTeamMoraleBoost) {
        // User won MOTM: team morale +1 & headline
        nextEventsState = {
          ...nextEventsState,
          teamMorale: Math.max(-5, Math.min(5, (nextEventsState.teamMorale ?? 0) + 1)),
        };
        extraNewsCues.push({
          id: `monthly-motm-r${matchRound}-${motm.teamId}`,
          kind: 'monthly_motm',
          round: matchRound,
          playerId: `motm-${motm.teamId}`,
          playerName: motm.managerName,
          position: 'MF',
          ovr: 0, // a manager has none
          clubName: motm.teamName,
          reason: `${awardRes.award.monthLabel}: ${motm.intervalWins}승 ${motm.intervalDraws}무 ${motm.intervalLosses}패 (승점 ${motm.intervalPoints} · 득실 ${motm.intervalGoalDiff >= 0 ? `+${motm.intervalGoalDiff}` : motm.intervalGoalDiff})`,
        });
      }
    }
  }

  return {
    playerConditions: finalConditions,
    managerEvents: nextEventsState,
    ...(nextInbox ? { managerInbox: nextInbox } : {}),
    pendingInjuryAlerts: nextPendingAlerts,
    tacticalAdaptation: nextTacticalAdaptation,
    awakenedPlayers: nextAwakenedPlayers,
    pendingAwakeningAlerts: nextPendingAwakeningAlerts,
    focusedDevelopmentPlayerIds: nextFocusedIds,
    awakeningProgressByPlayerId: nextAwakeningProgress,
    awakeningPremonitions: nextPremonitions,
    pendingPremonitionAlerts: nextPendingPremonitionAlerts,
    playerAdaptationMatches: nextAdaptationMatches,
    storyCrisisLog: nextStoryCrisisLog,
    commercialEventsTriggeredCount: nextCommercialCount,
    matchesSinceLastCommercialEvent: nextMatchesSinceCommercial,
    matchCashBonusM,
    ...(youthRes.growthEvents.length > 0
      ? { youthMatchGrowthEvents: youthRes.growthEvents }
      : {}),
    ...(youthMatchUpdatedById ? { youthMatchUpdatedById } : {}),
    roleFamiliarity: roleGrowthRes.nextRoleFamiliarity,
    ...(roleDevUpdatedById ? { roleDevUpdatedById } : {}),
    ...(() => {
      const roleReport = roleGrowthRes.report
        ? (userMatchResult.roleTurningPoints?.length ?? 0) > 0
          ? { ...roleGrowthRes.report, turningPoints: userMatchResult.roleTurningPoints }
          : roleGrowthRes.report
        : null;
      // v12.83.1 the match id ties the report to its own match (cup records carry the stage, not the league round)
      const fixtureId = userMatchResult.fixtureId;
      if (interventionImpacts.length === 0 && !tacticTrace) {
        return roleReport ? { lastPostMatchTacticsReport: { ...roleReport, fixtureId } } : {};
      }
      const base: import('../types/tactics').PostMatchTacticsGrowthReport = roleReport ?? {
        round: round ?? season.currentRound,
        competition,
        resonanceTone: 'neutral',
        resonanceSummary: '',
        resonanceXgDelta: 0,
        statGains: [],
        pressureEvents: [],
        playstyleUnlocks: [],
      };
      return {
        lastPostMatchTacticsReport: {
          ...base,
          fixtureId,
          ...(interventionImpacts.length > 0 ? { interventionImpacts } : {}),
          ...(tacticTrace ? { tacticTrace } : {}),
        },
      };
    })(),
    ...(roleGrowthRes.playstyleUnlocks.length > 0
      ? { newRolePlaystyleUnlocks: roleGrowthRes.playstyleUnlocks }
      : {}),
    ...(rolePlaystyleUnlockNewsCues.length > 0
      ? { rolePlaystyleUnlockNewsCues }
      : {}),
    ...(nextMonthlyAwards ? { monthlyAwards: nextMonthlyAwards } : {}),
    ...(extraNewsCues.length > 0 ? { extraNewsCues } : {}),
  };
}

function evaluateNextUpcomingSpotlightForState(params: {
  phase: GameState['phase'];
  season: SeasonState | null;
  dynasty?: import('../types/dynasty').DynastyCareerState | null;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  isStoryMode?: boolean;
  uclOverride?: import('../types/ucl').UclTournamentState | null;
}): BigMatchSpotlightInfo | null {
  const {
    phase,
    season,
    dynasty = null,
    starters,
    bench,
    isStoryMode = false,
    uclOverride,
  } = params;
  if (!season || isStoryMode) return null;
  const userSquad = [...starters, ...bench];

  if (phase === 'ucl') {
    const ucl = uclOverride ?? season.ucl;
    if (!ucl || ucl.completed || ucl.userEliminatedAt) return null;
    if (ucl.stage === 'special_transfer') return null;
    const nextFixture =
      ucl.stage === 'league_phase'
        ? findNextUserUclLeaguePhaseFixture(ucl, USER_CLUB_ID)
        : (getUserKnockoutFixtureInfo(ucl, USER_CLUB_ID)?.fixture ?? null);
    if (!nextFixture) return null;
    const oppId =
      nextFixture.homeTeamId === USER_CLUB_ID
        ? nextFixture.awayTeamId
        : nextFixture.homeTeamId;
    const oppClub = ucl.clubs.find((c) => c.id === oppId);
    if (!oppClub) return null;
    return evaluateBigMatchSpotlight({
      season,
      dynasty,
      userSquad,
      opponentClub: oppClub,
      opponentRoster: ucl.aiRosters[oppId] ?? [],
      competition: 'ucl',
      round: nextFixture.round,
      uclStage: ucl.stage,
      uclLeg: ucl.stage === 'final' ? null : ucl.knockoutLeg,
      isStoryMode,
    });
  }

  if (phase !== 'season') return null;

  // Check pending Domestic Cup user match first
  if (season.cup?.pendingStage) {
    const cupNode = findUserCupMatch(
      season.cup,
      season.cup.pendingStage,
      USER_CLUB_ID,
    );
    if (cupNode) {
      const oppId =
        cupNode.homeTeamId === USER_CLUB_ID
          ? cupNode.awayTeamId
          : cupNode.homeTeamId;
      const oppClub = season.clubs.find((c) => c.id === oppId);
      if (oppClub) {
        return evaluateBigMatchSpotlight({
          season,
          dynasty,
          userSquad,
          opponentClub: oppClub,
          opponentRoster: season.aiRosters[oppId] ?? [],
          competition: 'cup',
          round: season.currentRound,
          cupStage: season.cup.pendingStage,
          isStoryMode,
        });
      }
    }
  }

  // Next league round
  const nextRound = season.currentRound + 1;
  if (nextRound > season.totalRounds) return null;
  const nextFix = season.fixtures.find(
    (f) =>
      f.round === nextRound &&
      !f.played &&
      (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
  );
  if (!nextFix) return null;
  const oppId =
    nextFix.homeTeamId === USER_CLUB_ID
      ? nextFix.awayTeamId
      : nextFix.homeTeamId;
  const oppClub = season.clubs.find((c) => c.id === oppId);
  if (!oppClub) return null;
  return evaluateBigMatchSpotlight({
    season,
    dynasty,
    userSquad,
    opponentClub: oppClub,
    opponentRoster: season.aiRosters[oppId] ?? [],
    competition: 'league',
    round: nextRound,
    isStoryMode,
  });
}

/** v12.80 the background leagues of season one, rated from their own rosters like the user's league. */
function rateOpeningOtherLeagues(
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>,
): Partial<Record<LeagueId, OtherLeagueSeasonState>> {
  const next: Partial<Record<LeagueId, OtherLeagueSeasonState>> = {};
  for (const [lid, ol] of Object.entries(otherLeagues) as [LeagueId, OtherLeagueSeasonState | undefined][]) {
    if (!ol) continue;
    next[lid] = { ...ol, clubs: rateOpeningClubsFromRosters(ol.clubs, ol.aiRosters ?? {}, USER_CLUB_ID) };
  }
  return next;
}

/**
 * v12.63.0: the tactic a skipped / instant match is played with.
 * An explicit next-match tactic (tactics room) always wins; otherwise the default tactic,
 * varied by the assistant once its exposure reaches the warning band (unless switched off).
 */
function resolveSkipMatchTactic(
  season: SeasonState,
  formation: FormationId,
  managerTraitId: ManagerTraitId | null,
  honourNextMatchTactic = true,
): TacticId {
  if (honourNextMatchTactic && season.nextMatchTactic) return season.nextMatchTactic;
  if (season.skipAutoVariation === false) return season.defaultTactic;
  return pickAutoVariedTactic({
    history: season.tacticalAdaptation?.history ?? [],
    formation,
    preferred: season.defaultTactic,
    staffCoachId: season.staffCoach?.hiredCoachId ?? null,
    managerTraitId,
  });
}

/**
 * v12.91 a skipped match the assistant varied says so on its result: the default tactic it moved away from
 * is written on the last match (an explicit next-match tactic is the player's own pick, never a variation).
 */
function noteCoachVariation(before: SeasonState, after: SeasonState, played: TacticId): SeasonState {
  const last = after.lastUserMatch;
  if (!last || last === before.lastUserMatch) return after;
  if (before.nextMatchTactic || played === before.defaultTactic) return after;
  return { ...after, lastUserMatch: { ...last, coachVariedFrom: before.defaultTactic } };
}

function simulateFullSingleRound(
  season: SeasonState,
  formation: FormationId,
  tactic: TacticId,
  managerTraitId: ManagerTraitId | null,
  squadStarters: Player[],
  squadBench: Player[] = [],
  options?: {
    rawStarters?: (Player | null)[];
    rawBench?: (Player | null)[];
    teamName?: string;
    managerName?: string;
    allowEventTrigger?: boolean;
    isStoryMode?: boolean;
    dynasty?: import('../types/dynasty').DynastyCareerState | null;
    isSmallClub?: boolean;
    dynastyUsedCommercialIds?: string[];
    playerTactics?: PlayerTacticsConfig;
    teamStyle?: TeamStyleTweaks;
  },
): SeasonState {
  const nextRound = season.currentRound + 1;
  if (nextRound > season.totalRounds) return season;

  const workingConditions: PlayerConditionMap = {
    ...season.playerConditions,
  };
  const savedStarters = options?.rawStarters ?? squadStarters;
  const side = resolveMatchdaySide({
    starters: savedStarters,
    bench: options?.rawBench ?? squadBench,
    conditionMap: workingConditions,
    formation,
    managerTraitId,
    playerTactics: options?.playerTactics,
  });
  const { starters, bench } = side;
  const teamMorale = season.managerEvents?.teamMorale ?? 0;
  const effectiveUserStarters = applyUserMatchEffects(
    starters,
    workingConditions,
    teamMorale,
    season.monthlyAwards,
  );
  const effectiveUserBench = applyUserMatchEffects(
    side.fitBench,
    workingConditions,
    teamMorale,
    season.monthlyAwards,
  );

  const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
    userClubName: options?.teamName ?? null,
    formation,
    starters: effectiveUserStarters,
    tactic,
    managerTraitId,
    season,
  });

  const updatedClubs = season.clubs.map((c) =>
    c.id === USER_CLUB_ID
      ? {
          ...c,
          formation,
          defaultTactic: season.defaultTactic,
          att: ratings.att,
          mid: ratings.mid,
          def: ratings.def,
        }
      : c,
  );
  const clubsById: Record<string, Club> = {};
  for (const c of updatedClubs) clubsById[c.id] = c;

  const excludeIds = new Set<string>([
    ...starters.map((p) => p.id),
    ...bench.map((p) => p.id),
    ...(season.departedPlayerIds ?? []),
  ]);

  const roundResults: MatchResult[] = [];
  let userMatchResult = season.lastUserMatch;
  let completedUserSpotlight: BigMatchSpotlightInfo | null = null;

  const updatedFixtures = season.fixtures.map((fixture) => {
    if (fixture.round !== nextRound || fixture.played) return fixture;
    const homeClub = clubsById[fixture.homeTeamId];
    const awayClub = clubsById[fixture.awayTeamId];
    const homeIsUser = fixture.homeTeamId === USER_CLUB_ID;
    const awayIsUser = fixture.awayTeamId === USER_CLUB_ID;

    const homeAiPrep = homeIsUser
      ? null
      : prepareAiClubLineupForMatch({
          club: homeClub,
          baseRoster: season.aiRosters[fixture.homeTeamId] ?? [],
          conditionMap: workingConditions,
          excludeIds,
        });
    const awayAiPrep = awayIsUser
      ? null
      : prepareAiClubLineupForMatch({
          club: awayClub,
          baseRoster: season.aiRosters[fixture.awayTeamId] ?? [],
          conditionMap: workingConditions,
          excludeIds,
        });

    const homeRoster = homeIsUser
      ? effectiveUserStarters
      : homeAiPrep?.effectiveStarters ?? season.aiRosters[fixture.homeTeamId] ?? [];
    const awayRoster = awayIsUser
      ? effectiveUserStarters
      : awayAiPrep?.effectiveStarters ?? season.aiRosters[fixture.awayTeamId] ?? [];

    const isUserInvolved = homeIsUser || awayIsUser;

    let oppRank: number | undefined;
    let spotlightInfo: BigMatchSpotlightInfo | null = null;
    if (isUserInvolved) {
      const oppId = homeIsUser ? fixture.awayTeamId : fixture.homeTeamId;
      const oppClubObj = homeIsUser ? awayClub : homeClub;
      const oppRosterArr = homeIsUser ? awayRoster : homeRoster;
      const idx = season.standings.findIndex((r) => r.teamId === oppId);
      oppRank = idx === -1 ? undefined : idx + 1;
      spotlightInfo = evaluateBigMatchSpotlight({
        season,
        dynasty: options?.dynasty ?? null,
        userSquad: [...starters, ...bench],
        opponentClub: oppClubObj,
        opponentRoster: oppRosterArr,
        competition: 'league',
        round: nextRound,
        isStoryMode: Boolean(options?.isStoryMode),
      });
      completedUserSpotlight = spotlightInfo;
    }

    const result = simulateMatch(
      fixture,
      homeClub,
      awayClub,
      homeRoster,
      awayRoster,
      isUserInvolved
        ? {
            userClubId: USER_CLUB_ID,
            starters: effectiveUserStarters,
            bench: effectiveUserBench,
            formation,
            tactic,
            chemistry: chem.total,
            ratings,
            slotSynergies: chem.slotSynergies,
            managerTraitId,
            staffCoachId,
            tacticalHistory: season.tacticalAdaptation?.history,
            competition: 'league' as const,
            opponentRank: oppRank,
            allowAutoSubs: true,
            playerTactics: side.playerTactics,
            teamStyle: options?.teamStyle,
            roleFamiliarity: season.roleFamiliarity,
            focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
            preMatchGambit: null,
            spotlightInfo,
          }
        : undefined,
    );

    if (homeAiPrep) {
      commitAiClubPostMatchConditions({
        club: homeClub,
        rawStarters: homeAiPrep.rawStarters,
        fullClubSquad: homeAiPrep.fullClubSquad,
        conditionMap: workingConditions,
        competition: 'league',
        round: nextRound,
        isShortRest: false,
        outcome:
          result.homeGoals > result.awayGoals
            ? 'W'
            : result.homeGoals < result.awayGoals
              ? 'L'
              : 'D',
        goalDiff: result.homeGoals - result.awayGoals,
        cleanSheet: result.awayGoals === 0,
        result,
      });
    }
    if (awayAiPrep) {
      commitAiClubPostMatchConditions({
        club: awayClub,
        rawStarters: awayAiPrep.rawStarters,
        fullClubSquad: awayAiPrep.fullClubSquad,
        conditionMap: workingConditions,
        competition: 'league',
        round: nextRound,
        isShortRest: false,
        outcome:
          result.awayGoals > result.homeGoals
            ? 'W'
            : result.awayGoals < result.homeGoals
              ? 'L'
              : 'D',
        goalDiff: result.awayGoals - result.homeGoals,
        cleanSheet: result.homeGoals === 0,
        result,
      });
    }

    roundResults.push(result);
    if (isUserInvolved) {
      userMatchResult = result;
    }

    return { ...fixture, played: true, result };
  });

  const { standings, allPlayerStats } = applyRoundResults(
    season.standings,
    roundResults,
    clubsById,
    season.allPlayerStats,
    USER_CLUB_ID,
  );

  const nextUserHistory =
    userMatchResult && userMatchResult.round === nextRound
      ? [...season.userMatchHistory, userMatchResult]
      : season.userMatchHistory;

  const nextTrackers =
    userMatchResult && userMatchResult.round === nextRound
      ? updateTrackersForUserMatch(season.achievementTrackers, userMatchResult)
      : season.achievementTrackers;

  const syncedOtherLeagues = advanceOtherLeaguesToProgress(
    season.otherLeagues ??
      createOtherLeaguesState(season.leagueId, excludeIds, Math.random, 16),
    nextRound,
    season.totalRounds,
    Math.random,
    excludeIds,
    workingConditions,
  );

  const spotlightTrackingPatch = recordCompletedSpotlightMatch(
    season,
    completedUserSpotlight,
  );

  const interimSeason: SeasonState = {
    ...season,
    ...spotlightTrackingPatch,
    clubs: updatedClubs,
    fixtures: updatedFixtures,
    currentRound: nextRound,
    nextMatchTactic: null,
    nextMatchGambit: null,
    standings,
    otherLeagues: syncedOtherLeagues,
    lastUserMatch: userMatchResult,
    liveHalftime: null,
    userMatchHistory: nextUserHistory,
    allPlayerStats,
    achievementTrackers: nextTrackers,
  };

  const postCond = applyPostUserMatchConditionAndEvents({
    season: interimSeason,
    workingConditions,
    formation,
    tactic,
    managerTraitId,
    starters: side.starterSlots,
    bench: side.benchSlots,
    savedStarters,
    userMatchResult:
      userMatchResult && userMatchResult.round === nextRound
        ? userMatchResult
        : null,
    competition: 'league',
    round: nextRound,
    isShortRest: false,
    teamName: options?.teamName,
    managerName: options?.managerName,
    allowEventTrigger: options?.allowEventTrigger ?? false,
    isStoryMode: options?.isStoryMode,
    dynasty: options?.dynasty,
    isSmallClub: options?.isSmallClub,
    dynastyUsedCommercialIds: options?.dynastyUsedCommercialIds,
    playerTactics: options?.playerTactics,
  });

  return noteInjuryCovers(mergePostMatchUpdatesToSeason(interimSeason, postCond), side.covers, formation);
}

function updateTrackersForUserMatch(
  trackers: SeasonAchievementTrackers | undefined,
  result: MatchResult,
  userClubId = USER_CLUB_ID,
): SeasonAchievementTrackers {
  const base = trackers ?? createInitialTrackers();
  const isHome = result.homeTeamId === userClubId;
  const isAway = result.awayTeamId === userClubId;
  if (!isHome && !isAway) return base;

  const userGoals = isHome ? result.homeGoals : result.awayGoals;
  const oppGoals = isHome ? result.awayGoals : result.homeGoals;
  const userWon = result.extraTime
    ? result.extraTime.winnerTeamId === userClubId
    : userGoals > oppGoals;

  if (!userWon) return base;

  const htHome = result.halftimeHomeGoals;
  const htAway = result.halftimeAwayGoals;
  if (htHome === undefined || htAway === undefined) return base;

  const htUser = isHome ? htHome : htAway;
  const htOpp = isHome ? htAway : htHome;

  let comebackFrom2DownCount = base.comebackFrom2DownCount;
  let halftimeTacticComebackWins = base.halftimeTacticComebackWins;

  if (htOpp - htUser >= 2) {
    comebackFrom2DownCount += 1;
  }
  if (htOpp > htUser && result.halftimeAdjusted) {
    halftimeTacticComebackWins += 1;
  }

  return {
    ...base,
    comebackFrom2DownCount,
    halftimeTacticComebackWins,
  };
}

function syncCupAfterRound(params: {
  season: SeasonState;
  formation: FormationId;
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  starters: Player[];
  bench: Player[];
  autoResolveUserMatches: boolean;
  stopBeforeSpotlight?: boolean;
  rawStarters?: (Player | null)[];
  rawBench?: (Player | null)[];
  teamName?: string;
  managerName?: string;
  allowEventTrigger?: boolean;
  isStoryMode?: boolean;
  dynasty?: import('../types/dynasty').DynastyCareerState | null;
  isSmallClub?: boolean;
  dynastyUsedCommercialIds?: string[];
  playerTactics?: PlayerTacticsConfig;
  teamStyle?: TeamStyleTweaks;
}): SeasonState {
  const {
    season,
    formation,
    tactic,
    managerTraitId,
    starters: squadStarters,
    bench: squadBench,
    autoResolveUserMatches,
    stopBeforeSpotlight = false,
    rawStarters,
    rawBench,
    teamName,
    managerName,
    allowEventTrigger = false,
    isStoryMode = false,
    dynasty = null,
    isSmallClub = false,
    dynastyUsedCommercialIds = [],
    playerTactics,
    teamStyle,
  } = params;
  if (!season.cup || season.cup.completed) return season;

  let current = season;
  let guard = 0;

  while (current.cup && !current.cup.completed && guard < 4) {
    guard += 1;
    const triggered = checkCupStageTrigger(current.cup, current.currentRound);
    if (!triggered) break;

    const userNode = findUserCupMatch(current.cup, triggered, USER_CLUB_ID);
    if (userNode && !autoResolveUserMatches) {
      // Pause for user to play or skip their Domestic Cup match!
      return {
        ...current,
        cup: {
          ...current.cup,
          pendingStage: triggered,
        },
      };
    }

    const workingConditions: PlayerConditionMap = {
      ...current.playerConditions,
    };
    const savedStarters = rawStarters ?? squadStarters;
    const side = resolveMatchdaySide({
      starters: savedStarters,
      bench: rawBench ?? squadBench,
      conditionMap: workingConditions,
      formation,
      managerTraitId,
      playerTactics,
    });
    const { starters, bench } = side;
    const teamMorale = current.managerEvents?.teamMorale ?? 0;
    const effectiveUserStarters = applyUserMatchEffects(
      starters,
      workingConditions,
      teamMorale,
      current.monthlyAwards,
    );
    const effectiveUserBench = applyUserMatchEffects(
      side.fitBench,
      workingConditions,
      teamMorale,
      current.monthlyAwards,
    );

    // Either user was already eliminated OR fast-simming -> auto-resolve this cup stage
    const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
      userClubName: teamName ?? null,
      formation,
      starters: effectiveUserStarters,
      tactic,
      managerTraitId,
      season: current,
    });
    const clubsById: Record<string, Club> = Object.fromEntries(
      current.clubs.map((c) => [
        c.id,
        c.id === USER_CLUB_ID
          ? {
              ...c,
              formation,
              defaultTactic: current.defaultTactic,
              att: ratings.att,
              mid: ratings.mid,
              def: ratings.def,
            }
          : c,
      ]),
    );

    const excludeIds = new Set<string>([
      ...starters.map((p) => p.id),
      ...bench.map((p) => p.id),
      ...(current.departedPlayerIds ?? []),
    ]);

    let cupSpotlight: BigMatchSpotlightInfo | null = null;
    if (userNode) {
      const oppId =
        userNode.homeTeamId === USER_CLUB_ID
          ? userNode.awayTeamId
          : userNode.homeTeamId;
      const oppClub = clubsById[oppId];
      if (oppClub) {
        cupSpotlight = evaluateBigMatchSpotlight({
          season: current,
          dynasty,
          userSquad: [...starters, ...bench],
          opponentClub: oppClub,
          opponentRoster: current.aiRosters[oppId] ?? [],
          competition: 'cup',
          round: current.currentRound,
          cupStage: triggered,
          isStoryMode: Boolean(isStoryMode),
        });
      }
      if (
        stopBeforeSpotlight &&
        shouldBlockSkipForSpotlight(cupSpotlight, {
          isStoryMode: Boolean(isStoryMode),
        })
      ) {
        return {
          ...current,
          cup: {
            ...current.cup,
            pendingStage: triggered,
          },
        };
      }
    }

    const res = advanceCupStage({
      cup: current.cup,
      stage: triggered,
      clubsById,
      aiRosters: current.aiRosters,
      cupPlayerStats: current.cupPlayerStats,
      conditionMap: workingConditions,
      excludeIds,
      userContext: userNode
        ? {
            userClubId: USER_CLUB_ID,
            starters: effectiveUserStarters,
            bench: effectiveUserBench,
            formation,
            tactic,
            chemistry: chem.total,
            ratings,
            slotSynergies: chem.slotSynergies,
            managerTraitId,
            staffCoachId,
            tacticalHistory: current.tacticalAdaptation?.history,
            competition: 'cup',
            allowAutoSubs: true,
            playerTactics: side.playerTactics,
            teamStyle,
            roleFamiliarity: current.roleFamiliarity,
            focusedDevelopmentPlayerIds: current.focusedDevelopmentPlayerIds,
            preMatchGambit: null,
            spotlightInfo: cupSpotlight,
          }
        : undefined,
    });

    const cupSpotlightPatch = res.userResult
      ? recordCompletedSpotlightMatch(current, cupSpotlight)
      : {};

    const interimCupSeason: SeasonState = {
      ...current,
      ...cupSpotlightPatch,
      cup: res.cup,
      cupPlayerStats: res.cupPlayerStats,
      nextMatchGambit: userNode ? null : current.nextMatchGambit,
      userCupMatchHistory: res.userResult
        ? [...current.userCupMatchHistory, res.userResult]
        : current.userCupMatchHistory,
      lastUserMatch: res.userResult ?? current.lastUserMatch,
      achievementTrackers: res.userResult
        ? updateTrackersForUserMatch(current.achievementTrackers, res.userResult)
        : current.achievementTrackers,
      playerConditions: workingConditions,
    };

    if (res.userResult) {
      const postCond = applyPostUserMatchConditionAndEvents({
        season: interimCupSeason,
        workingConditions,
        formation,
        tactic,
        managerTraitId,
        starters: side.starterSlots,
        bench: side.benchSlots,
        savedStarters,
        userMatchResult: res.userResult,
        competition: 'cup',
        round: current.currentRound,
        isShortRest: true,
        teamName,
        managerName,
        allowEventTrigger,
        isStoryMode,
        dynasty,
        isSmallClub,
        dynastyUsedCommercialIds,
        playerTactics,
      });
      current = noteInjuryCovers(
        mergePostMatchUpdatesToSeason(interimCupSeason, postCond),
        side.covers,
        formation,
      );
    } else {
      current = interimCupSeason;
    }
  }

  return current;
}

function computeSeasonScoreFromState(state: GameState): SeasonState['seasonScore'] {
  if (!state.season) return null;
  const filledStarters = state.starters.filter((p): p is Player => p !== null);
  const { chem, ratings } = computeUserChemAndRatings({
    userClubName: state.userClub.name,
    formation: state.formation,
    starters: filledStarters,
    tactic: state.season.defaultTactic,
    managerTraitId: state.manager.traitId,
    season: state.season,
  });
  const userRow = state.season.standings.find((r) => r.teamId === USER_CLUB_ID);
  const finalRank = getUserRank(state.season.standings, USER_CLUB_ID);
  const played = Math.max(1, userRow?.played ?? state.season.totalRounds);
  const converted38Points = ((userRow?.points ?? 0) / played) * 38;

  const slotSynValues = Object.values(chem.slotSynergies);
  const avgSynergyOvrBonus =
    slotSynValues.length > 0
      ? Math.round(
          (slotSynValues.reduce((sum, s) => sum + s.totalBonus, 0) /
            slotSynValues.length) *
            100,
        ) / 100
      : 0;
  const managerSynergyCount = filledStarters.filter(
    (p) => evaluateManagerPlayerSynergy(p, state.manager.traitId).isMatch,
  ).length;

  const wonCup = didUserWinCup(state.season.cup, USER_CLUB_ID);
  const wonUcl = didUserWinUcl(state.season.ucl, USER_CLUB_ID);
  const uclMatches = state.season.userUclMatchHistory ?? [];
  const uclUnbeatenWin =
    wonUcl &&
    uclMatches.length > 0 &&
    uclMatches.every((m) => {
      const isHome = m.homeTeamId === USER_CLUB_ID;
      const ug = isHome ? m.homeGoals : m.awayGoals;
      const og = isHome ? m.awayGoals : m.homeGoals;
      if (m.extraTime?.penalties) {
        return m.extraTime.penalties.winnerTeamId === USER_CLUB_ID;
      }
      return ug >= og;
    });
  const uclPerfectWin =
    wonUcl &&
    uclMatches.length >= 8 &&
    uclMatches.every((m) => {
      const isHome = m.homeTeamId === USER_CLUB_ID;
      const ug = isHome ? m.homeGoals : m.awayGoals;
      const og = isHome ? m.awayGoals : m.homeGoals;
      return ug > og;
    });

  const managerRating = computeUserSeasonManagerRating({
    finalLeagueRank: finalRank,
    wonCup,
    wonUcl,
    leagueLosses: userRow?.lost ?? 0,
    leaguePlayed: played,
    converted38Points,
    chemistry: chem.total,
    managerSynergyCount,
  });

  const filledBench = state.bench.filter((p): p is Player => p !== null);
  const benchAvgOvr =
    filledBench.length > 0
      ? Math.round(
          (filledBench.reduce((sum, p) => sum + p.ovr, 0) /
            filledBench.length) *
            10,
        ) / 10
      : undefined;

  const tacticalFit =
    filledStarters.length > 0
      ? evaluateTeamTacticalProfile({
          starters: state.starters,
          formation: state.formation,
          tactic: state.season.defaultTactic,
          managerTraitId: state.manager.traitId,
          managerOvr: managerRating,
        }).tacticalFit
      : undefined;

  return computeSeasonScore({
    isStoryMode: Boolean(state.storyMode),
    leaguePoints: userRow?.points ?? 0,
    leaguePlayed: played,
    leagueGoalDifference: userRow?.goalDifference ?? 0,
    leagueLosses: userRow?.lost ?? 0,
    leagueGoalsFor: userRow?.goalsFor,
    leagueGoalsAgainst: userRow?.goalsAgainst,
    finalLeagueRank: finalRank,
    leagueId: state.season.leagueId,
    cup: state.season.cup,
    ucl: state.season.ucl,
    uclPerfectWin,
    uclUnbeatenWin,
    teamAvgOvr: ratings.rawOvr,
    benchAvgOvr,
    chemistry: chem.total,
    avgSynergyOvrBonus,
    managerSynergyCount,
    managerTraitId: state.manager.traitId,
    managerRating,
    tacticalFit,
    awards: state.season.awards,
    globalAwards: state.season.globalAwards ?? null,
    ffpTier: state.season.budgetState?.ffpTier ?? 0,
    ffpScoreMultiplier: state.season.budgetState?.scoreMultiplier ?? 1,
  });
}

function finalizeSeasonIfEnded(state: GameState): GameState {
  if (!state.season) return state;
  if (state.season.currentRound < state.season.totalRounds) return state;

  const filledStarters = state.starters.filter((p): p is Player => p !== null);
  const filledBench = state.bench.filter((p): p is Player => p !== null);

  // Ensure any remaining Domestic Cup stages are completed before season summary
  let finalSeason = state.season;
  if (finalSeason.cup && !finalSeason.cup.completed) {
    finalSeason = syncCupAfterRound({
      season: { ...finalSeason, currentRound: finalSeason.totalRounds },
      formation: state.formation,
      tactic: finalSeason.defaultTactic,
      managerTraitId: state.manager.traitId,
      starters: filledStarters,
      bench: filledBench,
      autoResolveUserMatches: true,
      playerTactics: state.playerTactics,
      teamStyle: state.teamStyle,
    });
  }

  const excludeIds = new Set<string>([
    ...filledStarters.map((p) => p.id),
    ...filledBench.map((p) => p.id),
    ...(finalSeason.departedPlayerIds ?? []),
  ]);

  const isStoryMode = Boolean(state.storyMode);
  const finalOtherLeagues = isStoryMode
    ? {}
    : advanceOtherLeaguesToProgress(
        finalSeason.otherLeagues ??
          createOtherLeaguesState(finalSeason.leagueId, excludeIds, Math.random, 16),
        finalSeason.totalRounds,
        finalSeason.totalRounds,
        Math.random,
        excludeIds,
      );

  const uclQualifiedSummary = isStoryMode
    ? []
    : buildFiveLeagueUclQualifiers({
        userLeagueId: finalSeason.leagueId,
        userLeagueClubs: finalSeason.clubs,
        userLeagueStandings: finalSeason.standings,
        otherLeagues: finalOtherLeagues,
      });

  const awards = computeSeasonAwards(
    finalSeason.allPlayerStats,
    finalSeason.standings,
    finalSeason.totalRounds,
  );

  const finalRank = getUserRank(finalSeason.standings, USER_CLUB_ID);

  let finalUcl = finalSeason.ucl;
  let finalUclPlayerStats = finalSeason.uclPlayerStats;
  let globalAwards: SeasonState['globalAwards'] = null;

  if (!isStoryMode && finalRank > 4) {
    // Non-UCL user: run background 36-team AI-only UCL to completion so Ballon d'Or & World Best XI
    // are awarded ONCE with full European results finalized!
    const chem = calculateChemistry(
      state.formation,
      filledStarters,
      finalSeason.defaultTactic,
      state.manager.traitId,
      undefined,
      { userClubName: state.userClub.name },
    );
    const ratings = calculateTeamRatings(
      state.formation,
      filledStarters,
      chem.total,
      state.manager.traitId,
      chem.slotSynergies,
      finalSeason.defaultTactic,
    );
    const userClubEntry = buildUserClubEntry(
      state.userClub,
      state.formation,
      finalSeason.defaultTactic,
      filledStarters,
      ratings,
    );
    const ownedIds = new Set<string>([
      ...filledStarters.map((p) => p.id),
      ...filledBench.map((p) => p.id),
    ]);
    const bgInit = createUclTournamentState({
      userLeagueId: finalSeason.leagueId,
      userClub: userClubEntry,
      userSquad: [...filledStarters, ...filledBench],
      userLeagueClubs: finalSeason.clubs,
      userLeagueStandings: finalSeason.standings,
      userAiRosters: finalSeason.aiRosters,
      otherLeagues: finalOtherLeagues,
      excludeIds,
      ownedIds,
      userParticipated: false,
      externalRostersOverride: hydrateDynastyExternalRosters(
        state.dynasty?.uclExternalRosters,
      ),
    });
    const bgSim = simulateUclToCompletion({
      ucl: bgInit.ucl,
      uclPlayerStats: bgInit.uclPlayerStats,
      excludeIds,
      ownedIds,
    });
    finalUcl = bgSim.ucl;
    finalUclPlayerStats = bgSim.uclPlayerStats;

    globalAwards = computeGlobalSeasonAwards({
      allLeaguePlayerStats: finalSeason.allPlayerStats,
      cupPlayerStats: finalSeason.cupPlayerStats,
      uclPlayerStats: finalUclPlayerStats,
      leagueStandings: finalSeason.standings,
      cup: finalSeason.cup,
      ucl: finalUcl,
      otherLeagues: finalOtherLeagues,
      userLeagueId: finalSeason.leagueId,
      excludeIds,
    });
  }
  // If finalRank <= 4: globalAwards stays null until UCL completes (awarded ONCE after UCL!)
  if (isStoryMode && !state.storyMode?.hasUcl) {
    // v12.72.0: UCL이 없는 스토리 시나리오도 리그·컵 결과로 시즌 시상을 한 번 연다.
    globalAwards = computeGlobalSeasonAwards({
      allLeaguePlayerStats: finalSeason.allPlayerStats,
      cupPlayerStats: finalSeason.cupPlayerStats,
      uclPlayerStats: {},
      leagueStandings: finalSeason.standings,
      cup: finalSeason.cup,
      ucl: null,
      otherLeagues: finalOtherLeagues,
      userLeagueId: finalSeason.leagueId,
      excludeIds,
    });
  }

  const handoff = isStoryMode
    ? null
    : buildPhase2HandoffState({
        userClub: state.userClub,
        managerTraitId: state.manager.traitId,
        leagueId: finalSeason.leagueId,
        formation: state.formation,
        defaultTactic: finalSeason.defaultTactic,
        starters: filledStarters,
        bench: filledBench,
        standings: finalSeason.standings,
        clubsInUserLeague: finalSeason.clubs,
        otherLeagues: finalOtherLeagues,
        playerStats: finalSeason.allPlayerStats,
        awards,
      });

  const nextState: GameState = {
    ...state,
    phase: 'season_end',
    phase2Handoff: handoff,
    season: {
      ...finalSeason,
      otherLeagues: finalOtherLeagues,
      uclQualifiedSummary,
      ucl: finalUcl,
      uclPlayerStats: finalUclPlayerStats,
      liveHalftime: null,
      // a scene left over from the last round has no screen to open on any more
      ...(finalSeason.managerEvents?.activeEvent || finalSeason.managerEvents?.lastResolution
        ? { managerEvents: { ...finalSeason.managerEvents, activeEvent: null, lastResolution: null } }
        : {}),
      awards,
      globalAwards,
      transferMarket: createClosedTransferState(
        finalSeason.transferMarket.completedWindows,
        finalSeason.transferMarket.history,
        finalSeason.transferMarket.tradeHistory ?? [],
      ),
    },
  };

  return {
    ...nextState,
    season: nextState.season
      ? {
          ...nextState.season,
          seasonScore: computeSeasonScoreFromState(nextState),
        }
      : null,
  };
}

/** Money, news and logs of one manager decision, whether it was taken face to face or on the phone. */
function applyManagerDecision(
  state: GameState,
  activeEv: ActiveManagerEvent,
  choiceId: string,
  rng?: () => number,
): { state: GameState; resolution: ManagerEventResolution } | null {
  if (!state.season) return null;
  const evState = state.season.managerEvents ?? createDefaultManagerEventsState();
  const resolved = resolveManagerEventChoice({
    event: activeEv,
    choiceId,
    starters: state.starters,
    bench: state.bench,
    conditionMap: state.season.playerConditions ?? {},
    currentTeamMorale: evState.teamMorale,
    ...(rng ? { rng } : {}),
  });

  // v11.4.0: Deferred commercial settlement — NEVER modifies mid-season `budgetState.transferCashM`!
  let nextPendingCommercialM = state.season.pendingCommercialRevenueM ?? 0;
  let nextCommercialTicketDeltaM = state.season.commercialTicketDeltaM ?? 0;
  let nextCommercialLogs = state.season.commercialDecisionLogs ?? [];
  let nextPendingCommercialNews = state.season.pendingCommercialNews ?? [];
  let nextDynasty = state.dynasty;

  if (activeEv.category === 'commercial' && !state.storyMode) {
    const cashDelta = resolved.resolution.deferredCashDeltaM ?? 0;
    const ticketDelta = resolved.resolution.ticketRevenueDeltaM ?? 0;
    const tone = resolved.resolution.commercialNewsTone ?? (cashDelta < 0 ? 'deficit' : 'positive');
    const comp: 'league' | 'cup' | 'ucl' =
      state.phase === 'ucl' ? 'ucl' : 'league';
    const roundNum =
      comp === 'ucl'
        ? (state.season.ucl?.leaguePhaseRound ?? 1)
        : Math.max(1, state.season.currentRound);

    nextPendingCommercialM += cashDelta;
    nextCommercialTicketDeltaM += ticketDelta;

    const parts: string[] = [];
    if (cashDelta !== 0) {
      parts.push(`오프시즌 ${cashDelta > 0 ? `+€${cashDelta}M` : `-€${Math.abs(cashDelta)}M`}`);
    }
    if (ticketDelta !== 0) {
      parts.push(`티켓 ${ticketDelta > 0 ? `+€${ticketDelta}M` : `-€${Math.abs(ticketDelta)}M`}`);
    }
    if (parts.length === 0) parts.push('돈 변동 없음');

    const logEntry: CommercialDecisionLog = {
      id: `com-${activeEv.templateId}-r${roundNum}-${Date.now().toString(36)}`,
      eventTitle: activeEv.title,
      chosenLabel: resolved.resolution.chosenLabel,
      round: roundNum,
      competition: comp,
      deferredCashDeltaM: cashDelta,
      ticketRevenueDeltaM: ticketDelta,
      wasRisky: resolved.resolution.wasRisky,
      riskSucceeded: resolved.resolution.riskSucceeded,
      tone,
      summary: parts.join(' · '),
    };
    nextCommercialLogs = [...nextCommercialLogs, logEntry];

    const newsCue: CommercialNewsCue = {
      id: `cnews-${activeEv.templateId}-r${roundNum}`,
      eventTitle: activeEv.title,
      chosenLabel: resolved.resolution.chosenLabel,
      headline:
        resolved.resolution.commercialNewsHeadline ??
        `${state.userClub.name}, '${activeEv.title}' 방침 정했다`,
      reactionText: resolved.resolution.reactionText,
      deferredCashDeltaM: cashDelta,
      ticketRevenueDeltaM: ticketDelta,
      tone,
      round: roundNum,
      competition: comp,
    };
    nextPendingCommercialNews = [newsCue, ...nextPendingCommercialNews].slice(0, 6);

    if (state.dynasty) {
      const prevUsed = state.dynasty.usedCommercialEventIds ?? [];
      if (!prevUsed.includes(activeEv.templateId)) {
        nextDynasty = {
          ...state.dynasty,
          usedCommercialEventIds: [...prevUsed, activeEv.templateId],
        };
      }
    }
  }

  return {
    resolution: resolved.resolution,
    state: {
      ...state,
      ...(nextDynasty !== state.dynasty ? { dynasty: nextDynasty } : {}),
      season: {
        ...state.season,
        playerConditions: resolved.nextConditionMap,
        pendingCommercialRevenueM: nextPendingCommercialM,
        commercialTicketDeltaM: nextCommercialTicketDeltaM,
        commercialDecisionLogs: nextCommercialLogs,
        pendingCommercialNews: nextPendingCommercialNews,
        managerEvents: { ...evState, teamMorale: resolved.nextTeamMorale },
      },
    },
  };
}

type GameAction =
  | { type: 'START_NEW_CAREER' }
  | { type: 'SELECT_CLUB_TIER'; payload: { tier: ClubTier } }
  | { type: 'CLUB_BUSINESS'; payload: ClubBusinessAction }
  | { type: 'PROCEED_TO_MANAGER_ROULETTE' }
  | { type: 'BACK_TO_CLUB_SETUP' }
  | { type: 'GO_TO_MANAGER_ROULETTE' }
  | {
      type: 'APPLY_USER_PROFILE';
      payload: {
        clubProfile: UserClubProfile;
        managerName: string;
        managerAvatar: ManagerAvatarConfig;
      };
    }
  | {
      type: 'UPDATE_MANAGER_PROFILE';
      payload: { name?: string; avatar?: Partial<ManagerAvatarConfig> };
    }
  | { type: 'SELECT_MANAGER_TRAIT'; payload: { traitId: ManagerTraitId } }
  | { type: 'SPIN_MANAGER_TRAIT' }
  | { type: 'CONFIRM_MANAGER_TRAIT' }
  | { type: 'UPDATE_CLUB_PROFILE'; payload: Partial<UserClubProfile> }
  | { type: 'SET_DRAFT_LEAGUE_POOL'; payload: { leagues: LeagueId[] } }
  | { type: 'CHANGE_FORMATION'; payload: { formation: FormationId } }
  | { type: 'AUTO_OPTIMIZE_LINEUP' }
  | { type: 'OPTIMIZE_HALFTIME_STARTERS'; payload?: { tactic?: TacticId } }
  | { type: 'SET_DEFAULT_TACTIC'; payload: { tactic: TacticId } }
  | {
      type: 'SET_TEAM_STYLE_AXIS';
      payload: { axis: TeamStyleAxisId; level: number; tactic?: TacticId };
    }
  | { type: 'RESET_TEAM_STYLE' }
  | { type: 'START_DRAFT' }
  | { type: 'SPIN_DRAFT_ROULETTE' }
  | { type: 'PICK_DRAFT_PLAYER'; payload: { player: Player } }
  | { type: 'AUTO_COMPLETE_DRAFT' }
  | {
      type: 'SWAP_SQUAD_POSITIONS';
      payload: {
        from: { area: 'starter' | 'bench'; index: number };
        to: { area: 'starter' | 'bench'; index: number };
      };
    }
  | { type: 'SELECT_LEAGUE'; payload: { leagueId: LeagueId } }
  | { type: 'SET_NEXT_MATCH_TACTIC'; payload: { tactic: TacticId | null } }
  | { type: 'SET_SKIP_AUTO_VARIATION'; payload: { enabled: boolean } }
  | { type: 'SET_NEXT_MATCH_GAMBIT'; payload: { gambit: PreMatchGambitId } }
  | { type: 'START_LIVE_MATCH' }
  | { type: 'ENTER_HALFTIME_LOCKER' }
  | { type: 'APPLY_LIVE_HALF_OUTCOME'; payload: { outcome: LiveHalfOutcome } }
  | {
      type: 'START_SECOND_HALF_BROADCAST';
      payload: { secondHalfTactic: TacticId; subPlayerIds?: string[]; firstHalfStarters?: Player[] };
    }
  | {
      type: 'APPLY_SECOND_HALF_LIVE_SUB';
      payload: {
        minute: number;
        subs: {
          starterIndex?: number;
          benchIndex?: number;
          outPlayerId?: string;
          inPlayerId?: string;
        }[];
        nextStarters?: (Player | null)[];
        nextBench?: (Player | null)[];
        firstHalfStarters: Player[];
        halftimeSubIds: string[];
      };
    }
  | {
      type: 'APPLY_LIVE_TOUCHLINE_DIRECTIVES';
      payload: {
        minute: number;
        directives: LiveTouchlineDirectives;
        firstHalfStarters?: Player[];
        halftimeSubIds?: string[];
        /** v12.78 the side's average live morale as the broadcast shows it */
        liveMoraleAverage?: number;
        /** v12.78 a role change riding this re-apply (the post-match report lists it) */
        roleChangeNote?: string;
        /** v12.79 the role change itself (the rest is played on the manager's adaptation to it) */
        roleChange?: { playerId: string; roleId: import('../types/tactics').PlayerRoleId | null };
      };
    }
  | { type: 'ENTER_EXTRA_TIME_BREAK' }
  | {
      type: 'START_EXTRA_TIME_BROADCAST';
      payload?: {
        etTactic?: TacticId;
        extraSub?: { starterIndex: number; benchIndex: number };
        firstHalfStarters?: Player[];
        halftimeSubIds?: string[];
      };
    }
  | { type: 'ENTER_ET_HALFTIME_LOCKER' }
  | {
      type: 'START_ET_SECOND_HALF_BROADCAST';
      payload?: {
        etTactic?: TacticId;
        firstHalfStarters?: Player[];
        halftimeSubIds?: string[];
      };
    }
  | { type: 'ENTER_PENALTY_SHOOTOUT' }
  | {
      type: 'COMMIT_LIVE_MATCH';
      payload?: { secondHalfTactic?: TacticId };
    }
  | { type: 'START_SOLO_STREAM_MATCH'; payload?: { stopAtSpotlight?: boolean } }
  | {
      type: 'ENTER_LIVE_BROADCAST_FROM_STREAM';
      payload: { minute: number; inPenalties?: boolean };
    }
  | { type: 'CANCEL_SOLO_STREAM_MATCH' }
  | {
      type: 'ABORT_STREAM_AND_START_LIVE_2D';
      payload?: { minute?: number; inPenalties?: boolean };
    }
  | {
      type: 'SIMULATE_SINGLE_MATCH_INSTANT';
      payload?: { stopAtSpotlight?: boolean; deferManagerEvents?: boolean };
    }
  | {
      type: 'SIMULATE_ONE_FAST_ROUND';
      payload: {
        stopAtTransfer: boolean;
        stopAtCup?: boolean;
        stopAtSpotlight?: boolean;
      };
    }
  | {
      type: 'SIMULATE_TO_NEXT_TRANSFER';
      payload?: { stopAtSpotlight?: boolean };
    }
  | {
      type: 'SKIP_TO_SEASON_END';
      payload?: { stopAtSpotlight?: boolean };
    }
  | { type: 'TRANSFER_SPIN_CLUBS' }
  | {
      type: 'TRANSFER_SUBMIT_OFFER';
      payload: {
        target: TransferTargetPlayer;
        outSlot: { area: 'starter' | 'bench'; index: number };
        cashOfferM?: number;
      };
    }
  | {
      type: 'TRADE_SUBMIT_PACKAGE';
      payload: {
        partnerClub: Club;
        partnerLeagueId: LeagueId;
        partnerClubRank: number;
        partnerLeagueSize: number;
        userSentSlots: { area: 'starter' | 'bench'; index: number }[];
        aiTargetPlayers: Player[];
        aiFillerPlayers?: Player[];
        cashOfferM?: number;
        overrideRoll?: number; // optional deterministic roll 0..100 for tests
      };
    }
  | {
      type: 'TRADE_ACCEPT_INCOMING';
      payload: { offerId: string };
    }
  | {
      type: 'TRADE_REJECT_INCOMING';
      payload: { offerId: string };
    }
  | { type: 'TRANSFER_CLOSE_WINDOW' }
  | {
      type: 'CASH_BUY_PLAYER';
      payload: {
        targetPlayer: Player;
        sellingClub: Club;
        sellingLeagueId: LeagueId;
        feeM: number;
        bargainId?: string;
        isBargainDeal?: boolean;
        initialMoralePenalty?: -1 | -2;
        skipHijackCheck?: boolean;
        acceptedFromCounterOffer?: boolean;
        rollHijack?: boolean;
      };
    }
  | {
      type: 'CASH_LOAN_PLAYER';
      payload: {
        loanId?: string;
        targetPlayer: Player;
        originClub: Club;
        originLeagueId: LeagueId;
        loanFeeM: number;
      };
    }
  | {
      type: 'CASH_SELL_PLAYER';
      payload: {
        playerId: string;
        buyingClub: Club;
        buyingLeagueId: LeagueId;
        cashM: number;
        isQuickSale?: boolean;
      };
    }
  | {
      type: 'RECORD_FAILED_NEGOTIATION';
      payload: {
        playerId: string;
        message?: string;
      };
    }
  | {
      type: 'RECORD_PITCHED_SALE';
      payload: {
        playerId: string;
      };
    }
  | {
      type: 'CASH_DECIDE_MEGA_OFFER';
      payload: { decision: 'accepted' | 'rejected' };
    }
  | {
      type: 'CASH_RELEASE_PLAYER';
      payload: { playerId: string };
    }
  | {
      type: 'CASH_SIGN_FREE_AGENT';
      payload: {
        playerId?: string;
        feeM?: number;
        emergencyFree?: boolean;
      };
    }
  | {
      type: 'CASH_RESOLVE_HIJACK';
      payload: { decision: 'match' | 'fold' };
    }
  | {
      type: 'CALL_UP_ACADEMY_YOUTH';
      payload: { youthPlayerId: string; releasePlayerId?: string };
    }
  | {
      type: 'SIGN_ALWAYS_FA_PLAYER';
      payload: { faPlayerId: string; releasePlayerId?: string };
    }
  | { type: 'HIRE_STAFF_COACH'; payload: { coachId: StaffCoachId } }
  | { type: 'SKIP_STAFF_COACH' }
  | { type: 'DISMISS_FFP_OPENING_NOTICE' }
  | { type: 'DISMISS_KICKOFF_BRIEFING' }
  | { type: 'DISMISS_MID_SEASON_REVIEW' }
  | { type: 'DISMISS_MONTHLY_AWARD_MODAL' }
  | { type: 'DISMISS_ADAPTATION_ALERT' }
  | { type: 'OPEN_STORY_HUB' }
  | {
      type: 'ENTER_STORY_SETUP';
      payload: { bundle: StoryScenarioDataBundle };
    }
  | {
      type: 'SET_STORY_MANAGER_TRAIT';
      payload: { traitId: ManagerTraitId };
    }
  | {
      type: 'START_STORY_SEASON';
      /** `seenEventIds`: manager events met in earlier scenarios */
      payload: { bundle: StoryScenarioDataBundle; seenEventIds?: readonly string[] };
    }
  | { type: 'RESUME_STORY_SAVE'; payload: { savedState: GameState } }
  | { type: 'EXIT_STORY_TO_TITLE' }
  | { type: 'MARK_STORY_CODEX_RECORDED' }
  | { type: 'DISMISS_AWAKENING_ALERT' }
  | { type: 'DISMISS_PREMONITION_ALERT' }
  | { type: 'TOGGLE_FOCUSED_DEVELOPMENT_PLAYER'; payload: { playerId: string } }
  | { type: 'MARK_CUP_CELEBRATED' }
  | { type: 'DISMISS_LEAGUE_FINALE_BANNER' }
  | { type: 'DISMISS_UCL_LP_STANDINGS_NOTICE' }
  | { type: 'DISMISS_UCL_MILESTONE'; payload?: { keepChampion?: boolean } }
  | { type: 'ENTER_UCL_MODE' }
  | {
      type: 'SIMULATE_UCL_LEAGUE_PHASE_TO_END';
      payload?: { stopAtSpotlight?: boolean };
    }
  | { type: 'SIMULATE_UCL_PLAYOFF_BYE' }
  | {
      type: 'SIMULATE_UCL_TO_END';
      payload?: { stopAtSpotlight?: boolean };
    }
  | { type: 'SKIP_UCL_TO_FINAL_SUMMARY' }
  | { type: 'FINISH_UCL_TO_SUMMARY' }
  | { type: 'RESOLVE_MANAGER_EVENT'; payload: { choiceId: string } }
  | { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' }
  /** v12.91 the manager's phone */
  | { type: 'ANSWER_INBOX_MESSAGE'; payload: { itemId: string; choiceId: string } }
  | { type: 'MARK_PHONE_READ'; payload: { ids: string[] } }
  | {
      type: 'DISMISS_INJURY_ALERTS';
      payload?: { autoReturnsToAdd?: InjuryAutoReturnEntry[] };
    }
  | {
      type: 'AUTO_REPLACE_INJURED_STARTER';
      payload: { starterSlotIndex: number; benchIndex: number; playerId: string };
    }
  | { type: 'DISMISS_INJURY_RETURN_TOAST'; payload?: { id?: string } }
  | { type: 'DISMISS_ROLE_PLAYSTYLE_TOAST'; payload?: { id?: string } }
  | { type: 'MARK_LEGACY_ARCHIVED' }
  | { type: 'ENTER_DYNASTY_OFFSEASON' }
  | { type: 'OFFSEASON_SET_STEP'; payload: { step: OffseasonStep } }
  | {
      type: 'OFFSEASON_DECIDE_CLASSIC';
      payload: { playerId: string; decision: 'renewed' | 'released' };
    }
  | {
      type: 'OFFSEASON_DECIDE_EXPIRING_CONTRACT';
      payload: { playerId: string; decision: 'renewed' | 'released' };
    }
  | {
      type: 'OFFSEASON_DECIDE_BIG_CLUB_BID';
      payload: { bidId: string; decision: 'accepted' | 'rejected' };
    }
  | {
      type: 'OFFSEASON_MARK_PLAYER_LISTED';
      payload: { playerId: string };
    }
  | {
      type: 'OFFSEASON_SELL_LISTED_PLAYER';
      payload: {
        playerId: string;
        buyingClub: Club;
        buyingLeagueId: LeagueId;
        offerCashM: number;
      };
    }
  | {
      type: 'OFFSEASON_SELECT_STAFF_COACH';
      payload: { coachId: StaffCoachId | null };
    }
  | {
      type: 'OFFSEASON_DECIDE_YOUTH';
      payload: { candidatePlayerId: string | null; releasePlayerId?: string };
    }
  | {
      type: 'OFFSEASON_SPIN_SUMMER_CLUBS';
      payload?: { preferredPosition?: Position };
    }
  | {
      type: 'OFFSEASON_SIGN_BOSMAN';
      payload: { bosmanTargetId: string; releasePlayerId?: string };
    }
  | {
      type: 'OFFSEASON_TRIGGER_BUYOUT';
      payload: { buyoutTargetId: string; releasePlayerId?: string };
    }
  | {
      type: 'OFFSEASON_ATTEMPT_CASH_SIGNING';
      payload: { targetPlayerId: string; extraCashOfferM?: number };
    }
  | {
      type: 'OFFSEASON_ATTEMPT_SUMMER_TRADE';
      payload: {
        clubReelIndex: number;
        userSentPlayerIds: string[];
        aiTargetPlayerIds: string[];
        aiFillerPlayerIds?: string[];
        cashOfferM?: number;
      };
    }
  | { type: 'OFFSEASON_RESOLVE_HIJACK'; payload: { matchBid: boolean } }
  | { type: 'OFFSEASON_EMERGENCY_FILL' }
  | { type: 'START_NEXT_DYNASTY_SEASON' }
  | { type: 'MARK_DYNASTY_ARCHIVED' }
  | { type: 'TRANSFER_RESOLVE_HIJACK'; payload: { matchBid: boolean } }
  | { type: 'MARK_NEWS_READ' }
  | { type: 'REFRESH_ROUND_NEWS' }
  | { type: 'SET_PLAYER_TACTICS'; payload: { config: PlayerTacticsConfig } }
  | {
      type: 'SET_PLAYER_INDIVIDUAL_ROLE';
      payload: { playerId: string; roleId: PlayerRoleId | null };
    }
  | {
      type: 'SET_FOCAL_POINT';
      payload: { playerId: string; mode: FocalPointMode } | null;
    }
  | {
      type: 'SET_SET_PIECE_TAKER';
      payload: { kind: 'penalty' | 'directFk' | 'cornerFk'; playerId: string | null };
    }
  | { type: 'SET_SUBSTITUTION_POLICY'; payload: Partial<SubstitutionPolicy> }
  | { type: 'RESET_PLAYER_TACTICS' }
  | { type: 'CLUBHOUSE_ENCOURAGE_PLAYER'; payload: { playerId: string } }
  | { type: 'COMPLETE_CLUBHOUSE_DRILL'; payload: ClubhouseDrillCompletionPayload }
  | { type: 'RESET_GAME' }
  /** v12.61: header "타이틀로" — leaves the run without deleting any save (story keeps its own slot). */
  | { type: 'RETURN_TO_TITLE' }
  /** v12.61: title "이어하기" — the career save loaded by the provider. */
  | { type: 'RESUME_CAREER_SAVE'; payload: { savedState: GameState } };

/**
 * v12.59.0 the tactic the user's side is playing right now in a live broadcast: the kick-off tactic in
 * the first half (and in the locker until the second half starts), then the one the second half / extra
 * time was started with. `null` outside a live broadcast (and in the auto stream, which is not shown).
 */
export function resolveLiveBroadcastUserTactic(
  halftime: LiveHalftimeState | null | undefined,
): TacticId | null {
  if (!halftime || halftime.streamAutoMode) return null;
  if (halftime.phase === 'first_half' || halftime.phase === 'halftime') {
    return halftime.userTacticAtKickoff ?? null;
  }
  const r = halftime.fullMatchResult;
  const played = r ? (halftime.isUserHome ? r.homeTactic : r.awayTactic) : undefined;
  return played ?? halftime.userTacticAtKickoff ?? null;
}

function buildUserExclusionSets(
  starters: (Player | null)[],
  bench: (Player | null)[],
  departedPlayerIds?: string[],
): { ownedIds: Set<string>; excludeIds: Set<string> } {
  const ownedIds = new Set<string>();
  for (const p of starters) {
    if (p) ownedIds.add(p.id);
  }
  for (const p of bench) {
    if (p) ownedIds.add(p.id);
  }
  const excludeIds = new Set<string>([
    ...ownedIds,
    ...(departedPlayerIds ?? []),
  ]);
  return { ownedIds, excludeIds };
}

/**
 * v12.61: constraints for the user's one-click lineup optimize — injured / suspended players are kept
 * out of the XI (they stay on the bench) and individual role holders keep a suitable slot.
 */
/** v12.62 the seeded stream for one stage of the user's live match (old saves fall back to the fixture id). */
function liveMatchRng(halftime: LiveHalftimeState, stage: string): () => number {
  return createMatchRng(`${halftime.resultSeed ?? halftime.fixtureId}|${stage}`);
}

/**
 * v12.87 the solo tie settled once the pitch has decided extra time: the leader, or a shoot-out from the
 * men who finished the match (my XI as it stands, the opponent's match-day XI, my designated taker).
 */
function settleSoloLiveExtraTime(state: GameState, halftime: LiveHalftimeState, result: MatchResult): MatchResult {
  const season = state.season;
  if (!season) return result;
  const activeClubs = halftime.competition === 'ucl' && season.ucl ? season.ucl.clubs : season.clubs;
  const activeAiRosters = halftime.competition === 'ucl' && season.ucl ? season.ucl.aiRosters : season.aiRosters;
  const homeClub = activeClubs.find((c) => c.id === halftime.homeTeamId);
  const awayClub = activeClubs.find((c) => c.id === halftime.awayTeamId);
  if (!homeClub || !awayClub) return result;
  const filledStarters = state.starters.filter((p): p is Player => p !== null);
  const filledBench = state.bench.filter((p): p is Player => p !== null);
  const oppId = halftime.isUserHome ? halftime.awayTeamId : halftime.homeTeamId;
  const { ownedIds, excludeIds } = buildUserExclusionSets(filledStarters, filledBench, season.departedPlayerIds);
  const oppRoster = buildSafeOpponentLiveRoster({
    club: halftime.isUserHome ? awayClub : homeClub,
    baseRoster: activeAiRosters[oppId] ?? [],
    conditionMap: season.playerConditions,
    ownedIds,
    excludeIds,
  });
  const myTaker = state.playerTactics?.setPieceTakers?.penaltyPlayerId ?? null;
  return settleExtraTimeAfterPlay({
    result,
    homeClub,
    awayClub,
    homeRoster: halftime.isUserHome ? filledStarters : oppRoster,
    awayRoster: halftime.isUserHome ? oppRoster : filledStarters,
    homePenaltyTakerId: halftime.isUserHome ? myTaker : null,
    awayPenaltyTakerId: halftime.isUserHome ? null : myTaker,
    aggHomeBeforeMatch: halftime.aggHomeBeforeMatch,
    aggAwayBeforeMatch: halftime.aggAwayBeforeMatch,
    awayGoalsRule: halftime.awayGoalsRule,
    rng: liveMatchRng(halftime, 'pens-live'),
  });
}

function buildUserLineupConstraints(state: GameState): LineupConstraintOptions {
  const conditionMap = state.season?.playerConditions;
  let unavailableIds: Set<string> | null = null;
  if (conditionMap) {
    for (const p of [...state.starters, ...state.bench]) {
      if (p && isPlayerUnavailable(conditionMap[p.id])) {
        if (!unavailableIds) unavailableIds = new Set<string>();
        unavailableIds.add(p.id);
      }
    }
  }
  // v12.72.0: 스토리에서는 '빠른 선발'이 집중 육성(각성 미션) 대상을 벤치로 빼지 않는다 (주 포지션 칸이 있을 때).
  const storyFocusIds = state.storyMode
    ? (state.season?.focusedDevelopmentPlayerIds ?? state.storyMode.awakeningFocusPlayerIds ?? [])
    : [];
  return {
    unavailableIds,
    individualRoles: state.playerTactics?.individualRoles ?? null,
    ...(storyFocusIds.length > 0 ? { preferStartIds: new Set(storyFocusIds) } : {}),
  };
}

function sanitizeRosterMapForUser(params: {
  rosters: Record<string, Player[]> | undefined;
  clubs: Club[];
  leagueIdByClubId?: Map<string, LeagueId>;
  defaultLeagueId: LeagueId;
  ownedIds: Set<string>;
  excludeIds: Set<string>;
}): Record<string, Player[]> {
  const {
    rosters,
    clubs,
    leagueIdByClubId,
    defaultLeagueId,
    ownedIds,
    excludeIds,
  } = params;
  if (!rosters) return {};
  if (ownedIds.size === 0) return rosters;
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const out: Record<string, Player[]> = {};
  for (const [cid, list] of Object.entries(rosters)) {
    if (cid === USER_CLUB_ID) {
      out[cid] = list;
      continue;
    }
    const club = clubById.get(cid);
    if (!club) {
      out[cid] = list.filter((p) => !ownedIds.has(p.id));
      continue;
    }
    out[cid] = sanitizeAiClubRoster({
      club,
      leagueId: leagueIdByClubId?.get(cid) ?? defaultLeagueId,
      roster: list,
      ownedIds,
      excludeIds,
    });
  }
  return out;
}

/**
 * v12.59.0 who a man on a live match's record is: the user's squad (as it stood before and during the
 * match) and the two sides' rosters - so a goal / an assist the record shows always lands on a rating row.
 */
function buildLiveMatchCreditRoster(
  state: GameState,
  season: SeasonState,
  halftime: LiveHalftimeState,
): (teamId: string, playerId: string) => MatchCreditRosterEntry | undefined {
  const byTeam = new Map<string, Map<string, Player>>();
  const add = (teamId: string, players: readonly (Player | null | undefined)[] | undefined) => {
    if (!players) return;
    let m = byTeam.get(teamId);
    if (!m) {
      m = new Map();
      byTeam.set(teamId, m);
    }
    for (const p of players) if (p && !m.has(p.id)) m.set(p.id, p);
  };
  add(USER_CLUB_ID, halftime.preMatchStarters);
  add(USER_CLUB_ID, halftime.preMatchBench);
  add(USER_CLUB_ID, state.starters);
  add(USER_CLUB_ID, state.bench);
  for (const teamId of [halftime.homeTeamId, halftime.awayTeamId]) {
    if (teamId === USER_CLUB_ID) continue;
    add(teamId, season.ucl?.aiRosters?.[teamId]);
    add(teamId, season.aiRosters?.[teamId]);
  }
  return (teamId, playerId) => {
    const p = byTeam.get(teamId)?.get(playerId);
    if (!p) return undefined;
    const fallback: SubPosition =
      p.position === 'GK' ? 'GK' : p.position === 'DF' ? 'CB' : p.position === 'FW' ? 'ST' : 'CM';
    return { playerName: p.name, position: p.position, subPosition: p.mainPositions[0] ?? fallback };
  };
}

interface UclRunView {
  ucl: UclTournamentState;
  uclPlayerStats: Record<string, PlayerSeasonStats>;
  /** my matches of this run so far, with the ones still to be settled */
  userMatches: MatchResult[];
}

/**
 * v12.91 several UCL matches played in one go. The whole road is played first and each of my matches then
 * updates the squad, as before. Once one of them changes who can play the next (a new injury, a man back),
 * the matches after it are thrown away and played again with the men who are fit. With nobody hurt nothing
 * is replayed, so the matches and the order of the random draws are the old ones.
 */
function playUclRun(params: {
  ucl: UclTournamentState;
  uclPlayerStats: Record<string, PlayerSeasonStats>;
  conditions: PlayerConditionMap;
  sideFor: (conditions: PlayerConditionMap) => MatchdaySide;
  simulate: (from: {
    ucl: UclTournamentState;
    uclPlayerStats: Record<string, PlayerSeasonStats>;
    side: MatchdaySide;
    conditions: PlayerConditionMap;
    onStepComplete: (ucl: UclTournamentState, stats: Record<string, PlayerSeasonStats>) => void;
  }) => {
    ucl: UclTournamentState;
    uclPlayerStats: Record<string, PlayerSeasonStats>;
    newUserMatches: MatchResult[];
  };
  /** settles one of my matches and returns the squad's conditions after it */
  settleMatch: (
    match: MatchResult,
    side: MatchdaySide,
    conditions: PlayerConditionMap,
    view: UclRunView,
  ) => PlayerConditionMap;
  onStepKept?: (ucl: UclTournamentState, stats: Record<string, PlayerSeasonStats>) => void;
}): UclRunView & { conditions: PlayerConditionMap; covers: InjuryCover[] } {
  const lineupKey = (side: MatchdaySide) =>
    [...side.starters, ...side.fitBench].map((p) => p.id).join('|');
  const settled: MatchResult[] = [];
  const covers: InjuryCover[] = [];
  let from = { ucl: params.ucl, uclPlayerStats: params.uclPlayerStats };
  let conditions = params.conditions;
  for (;;) {
    const side = params.sideFor(conditions);
    const steps: { ucl: UclTournamentState; stats: Record<string, PlayerSeasonStats>; conditions: PlayerConditionMap }[] = [];
    const running = { ...conditions };
    const res = params.simulate({
      ...from,
      side,
      conditions: running,
      onStepComplete: (ucl, stats) => steps.push({ ucl, stats, conditions: { ...running } }),
    });
    const view: UclRunView = {
      ucl: res.ucl,
      uclPlayerStats: res.uclPlayerStats,
      userMatches: [...settled, ...res.newUserMatches],
    };
    conditions = running;
    let replayFrom: (typeof steps)[number] | null = null;
    for (const match of res.newUserMatches) {
      settled.push(match);
      covers.push(...side.covers);
      conditions = params.settleMatch(match, side, conditions, view);
      const isLast = settled.length === view.userMatches.length;
      if (!isLast && lineupKey(params.sideFor(conditions)) !== lineupKey(side)) {
        replayFrom = steps.find((step) => step.ucl.lastUserMatch === match) ?? null;
        if (replayFrom) break;
      }
    }
    const keptSteps = replayFrom ? steps.slice(0, steps.indexOf(replayFrom) + 1) : steps;
    for (const step of keptSteps) params.onStepKept?.(step.ucl, step.stats);
    if (!replayFrom) return { ...view, conditions, covers };
    // the other clubs go back to where they stood after that match, my squad keeps what it went through
    const mine: PlayerConditionMap = {};
    for (const p of [...side.starters, ...side.bench]) {
      if (conditions[p.id]) mine[p.id] = conditions[p.id];
    }
    conditions = { ...replayFrom.conditions, ...mine };
    from = { ucl: replayFrom.ucl, uclPlayerStats: replayFrom.stats };
  }
}

/** The season as it stands while (or after) one UCL run is settled. */
function withUclRunView(
  season: SeasonState,
  seasonBefore: SeasonState,
  view: UclRunView,
  conditions: PlayerConditionMap,
): SeasonState {
  return {
    ...season,
    ucl: view.ucl,
    uclPlayerStats: view.uclPlayerStats,
    userUclMatchHistory: [...seasonBefore.userUclMatchHistory, ...view.userMatches],
    lastUserMatch: view.userMatches[view.userMatches.length - 1] ?? seasonBefore.lastUserMatch,
    playerConditions: conditions,
  };
}

/** v12.91 the other clubs' elevens without the men who are out, for the quick finish that skips their conditions. */
function withFitUclRosters(
  ucl: UclTournamentState,
  conditionMap: PlayerConditionMap | undefined,
  excludeIds: Set<string>,
  ownedIds: Set<string>,
): UclTournamentState {
  if (!conditionMap) return ucl;
  const aiRosters = { ...ucl.aiRosters };
  let changed = false;
  for (const club of ucl.clubs) {
    const roster = aiRosters[club.id];
    if (club.id === USER_CLUB_ID || !roster?.slice(0, 11).some((p) => isPlayerUnavailable(conditionMap[p.id]))) continue;
    aiRosters[club.id] = prepareAiClubLineupForMatch({
      club,
      baseRoster: roster,
      conditionMap,
      excludeIds,
      ownedIds,
    }).rawStarters;
    changed = true;
  }
  return changed ? { ...ucl, aiRosters } : ucl;
}

function commitLiveMatchResult(
  state: GameState,
  rawUserMatchResult: MatchResult,
): GameState {
  const season = state.season;
  const halftime = season?.liveHalftime ?? null;
  if (!season || !halftime) return state;

  // v12.59.0 every goal / assist on the record is credited to its man before the season reads the ratings
  const userMatchResult = reconcileMatchCreditRatings(
    rawUserMatchResult,
    buildLiveMatchCreditRoster(state, season, halftime),
  );
  // v12.78 my touchline moments and the play either side of them
  const interventionImpacts = computeInterventionImpacts({
    interventions: collectMatchInterventions({
      log: halftime.interventionLog,
      liveSubs: halftime.liveSubs,
    }),
    events: allMatchEvents(userMatchResult),
    myTeamId: USER_CLUB_ID,
    endMinute: userMatchResult.extraTime ? 120 : 90,
  });
  // v12.82.0 what the pitch showed of my attacking focal point (the halves played on it)
  const focalPoint = state.playerTactics?.focalPoint ?? null;
  const tacticTrace = buildFocalTacticTrace({
    trace: halftime.liveTrace,
    focalPoint,
    playerName: focalPoint
      ? (buildLiveMatchCreditRoster(state, season, halftime)(USER_CLUB_ID, focalPoint.playerId)?.playerName ?? null)
      : null,
  });

  // Restore original pre-match starting XI, bench, and formation so in-match subs
  // only apply to that fixture and never overwrite the user's saved starting lineup!
  const restoredStarters = halftime.preMatchStarters
    ? [...halftime.preMatchStarters]
    : state.starters;
  const restoredBench = halftime.preMatchBench
    ? [...halftime.preMatchBench]
    : state.bench;
  const restoredFormation = halftime.preMatchFormation ?? state.formation;
  // v12.91 who really kicked off (a bench man may have covered for an injured starter)
  const kickoffStarters = halftime.kickoffStarters ?? restoredStarters;
  const kickoffBench = halftime.kickoffBench ?? restoredBench;

  const filledStarters = restoredStarters.filter((p): p is Player => p !== null);
  const filledBench = restoredBench.filter((p): p is Player => p !== null);
  const activeTactic = season.defaultTactic;
  const workingConditions: PlayerConditionMap = {
    ...season.playerConditions,
  };
  const { ownedIds, excludeIds } = buildUserExclusionSets(
    filledStarters,
    filledBench,
    season.departedPlayerIds,
  );

  const { ratings } = computeUserChemAndRatings({
    userClubName: state.userClub.name,
    formation: restoredFormation,
    starters: filledStarters,
    tactic: activeTactic,
    managerTraitId: state.manager.traitId,
    season,
  });

  const updatedClubs = season.clubs.map((c) =>
    c.id === USER_CLUB_ID
      ? {
          ...c,
          formation: restoredFormation,
          defaultTactic: season.defaultTactic,
          att: ratings.att,
          mid: ratings.mid,
          def: ratings.def,
        }
      : c,
  );
  const clubsById: Record<string, Club> = {};
  for (const c of updatedClubs) clubsById[c.id] = c;

  // --- Branch 1: Domestic Cup Live Match ---
  if (halftime.competition === 'cup' && season.cup?.pendingStage) {
    const stage = season.cup.pendingStage;
    const cupRes = advanceCupStage({
      cup: season.cup,
      stage,
      clubsById,
      aiRosters: season.aiRosters,
      cupPlayerStats: season.cupPlayerStats,
      precomputedUserResult: userMatchResult,
      conditionMap: workingConditions,
      excludeIds,
    });
    const finalUserCupMatch = cupRes.userResult ?? userMatchResult;
    const cupSpotlightPatch = recordCompletedSpotlightMatch(
      season,
      halftime.spotlightInfo,
    );
    const interimCupSeason: SeasonState = {
      ...season,
      ...cupSpotlightPatch,
      clubs: updatedClubs,
      cup: cupRes.cup,
      cupPlayerStats: cupRes.cupPlayerStats,
      userCupMatchHistory: [...season.userCupMatchHistory, finalUserCupMatch],
      lastUserMatch: finalUserCupMatch,
      liveHalftime: null,
      nextMatchTactic: null,
      nextMatchGambit: null,
      achievementTrackers: updateTrackersForUserMatch(
        season.achievementTrackers,
        finalUserCupMatch,
      ),
    };
    const postCond = applyPostUserMatchConditionAndEvents({
      season: interimCupSeason,
      workingConditions,
      formation: restoredFormation,
      tactic: halftime.userTacticAtKickoff,
      managerTraitId: state.manager.traitId,
      starters: kickoffStarters,
      bench: kickoffBench,
      savedStarters: restoredStarters,
      userMatchResult: finalUserCupMatch,
      competition: 'cup',
      round: season.currentRound,
      isShortRest: true,
      teamName: state.userClub.name,
      managerName: state.manager.name,
      allowEventTrigger: true,
      isStoryMode: Boolean(state.storyMode),
      dynasty: state.dynasty,
      isSmallClub: state.clubTier === 'small',
      dynastyUsedCommercialIds: state.dynasty?.usedCommercialEventIds ?? [],
      liveSubs: halftime.liveSubs,
      interventionImpacts,
      tacticTrace,
      playerTactics: state.playerTactics,
    });
    const nextSeason: SeasonState = mergePostMatchUpdatesToSeason(
      interimCupSeason,
      postCond,
    );
    return {
      ...state,
      formation: restoredFormation,
      starters: restoredStarters,
      bench: restoredBench,
      season: nextSeason,
    };
  }

  // --- Branch 2: UEFA Champions League Live Match ---
  if (halftime.competition === 'ucl' && season.ucl) {
    const ucl = {
      ...season.ucl,
      clubs: season.ucl.clubs.map((c) =>
        c.id === USER_CLUB_ID
          ? {
              ...c,
              formation: restoredFormation,
              defaultTactic: season.defaultTactic,
              att: ratings.att,
              mid: ratings.mid,
              def: ratings.def,
            }
          : c,
      ),
    };
    const uclRes =
      ucl.stage === 'league_phase'
        ? simulateUclLeaguePhaseRound({
            ucl,
            uclPlayerStats: season.uclPlayerStats,
            precomputedUserResult: userMatchResult,
            conditionMap: workingConditions,
            excludeIds,
            ownedIds,
          })
        : advanceUclKnockoutLeg({
            ucl,
            uclPlayerStats: season.uclPlayerStats,
            precomputedUserResult: userMatchResult,
            conditionMap: workingConditions,
            excludeIds,
            ownedIds,
          });
    const finalUserUclMatch = uclRes.userResult ?? userMatchResult;
    const uclSpotlightPatch = recordCompletedSpotlightMatch(
      season,
      halftime.spotlightInfo,
    );
    const interimUclSeason: SeasonState = {
      ...season,
      ...uclSpotlightPatch,
      clubs: updatedClubs,
      ucl: uclRes.ucl,
      uclPlayerStats: uclRes.uclPlayerStats,
      userUclMatchHistory: [...season.userUclMatchHistory, finalUserUclMatch],
      lastUserMatch: finalUserUclMatch,
      liveHalftime: null,
      nextMatchTactic: null,
      nextMatchGambit: null,
      achievementTrackers: updateTrackersForUserMatch(
        season.achievementTrackers,
        finalUserUclMatch,
      ),
    };
    const postCond = applyPostUserMatchConditionAndEvents({
      season: interimUclSeason,
      workingConditions,
      formation: restoredFormation,
      tactic: halftime.userTacticAtKickoff,
      managerTraitId: state.manager.traitId,
      starters: kickoffStarters,
      bench: kickoffBench,
      savedStarters: restoredStarters,
      userMatchResult: finalUserUclMatch,
      competition: 'ucl',
      round: halftime.round,
      isShortRest: true,
      teamName: state.userClub.name,
      managerName: state.manager.name,
      allowEventTrigger: true,
      isStoryMode: Boolean(state.storyMode),
      dynasty: state.dynasty,
      isSmallClub: state.clubTier === 'small',
      dynastyUsedCommercialIds: state.dynasty?.usedCommercialEventIds ?? [],
      liveSubs: halftime.liveSubs,
      interventionImpacts,
      tacticTrace,
      playerTactics: state.playerTactics,
    });
    const nextSeason: SeasonState = mergePostMatchUpdatesToSeason(
      interimUclSeason,
      postCond,
    );
    return {
      ...state,
      formation: restoredFormation,
      starters: restoredStarters,
      bench: restoredBench,
      season: nextSeason,
    };
  }

  // --- Branch 3: Regular League Live Match ---
  if (state.phase !== 'season') return state;
  const nextRound = halftime.round;

  const roundResults: MatchResult[] = [userMatchResult];
  const updatedFixtures = season.fixtures.map((fixture) => {
    if (fixture.round !== nextRound || fixture.played) return fixture;
    if (fixture.id === halftime.fixtureId) {
      // Update opponent AI squad conditions for user's live opponent
      const oppId =
        fixture.homeTeamId === USER_CLUB_ID
          ? fixture.awayTeamId
          : fixture.homeTeamId;
      const oppClub = clubsById[oppId];
      if (oppClub) {
        const oppPrep = prepareAiClubLineupForMatch({
          club: oppClub,
          baseRoster: season.aiRosters[oppId] ?? [],
          conditionMap: workingConditions,
          excludeIds,
        });
        const oppGoals =
          fixture.homeTeamId === USER_CLUB_ID
            ? userMatchResult.awayGoals
            : userMatchResult.homeGoals;
        const userGoals =
          fixture.homeTeamId === USER_CLUB_ID
            ? userMatchResult.homeGoals
            : userMatchResult.awayGoals;
        commitAiClubPostMatchConditions({
          club: oppClub,
          rawStarters: oppPrep.rawStarters,
          fullClubSquad: oppPrep.fullClubSquad,
          conditionMap: workingConditions,
          competition: 'league',
          round: nextRound,
          isShortRest: false,
          outcome:
            oppGoals > userGoals ? 'W' : oppGoals < userGoals ? 'L' : 'D',
          goalDiff: oppGoals - userGoals,
          cleanSheet: userGoals === 0,
          result: userMatchResult,
        });
      }
      return { ...fixture, played: true, result: userMatchResult };
    }
    const homeClub = clubsById[fixture.homeTeamId];
    const awayClub = clubsById[fixture.awayTeamId];
    const homeAiPrep = prepareAiClubLineupForMatch({
      club: homeClub,
      baseRoster: season.aiRosters[fixture.homeTeamId] ?? [],
      conditionMap: workingConditions,
      excludeIds,
    });
    const awayAiPrep = prepareAiClubLineupForMatch({
      club: awayClub,
      baseRoster: season.aiRosters[fixture.awayTeamId] ?? [],
      conditionMap: workingConditions,
      excludeIds,
    });
    const res = simulateMatch(
      fixture,
      homeClub,
      awayClub,
      homeAiPrep.effectiveStarters,
      awayAiPrep.effectiveStarters,
    );
    commitAiClubPostMatchConditions({
      club: homeClub,
      rawStarters: homeAiPrep.rawStarters,
      fullClubSquad: homeAiPrep.fullClubSquad,
      conditionMap: workingConditions,
      competition: 'league',
      round: nextRound,
      isShortRest: false,
      outcome:
        res.homeGoals > res.awayGoals
          ? 'W'
          : res.homeGoals < res.awayGoals
            ? 'L'
            : 'D',
      goalDiff: res.homeGoals - res.awayGoals,
      cleanSheet: res.awayGoals === 0,
      result: res,
    });
    commitAiClubPostMatchConditions({
      club: awayClub,
      rawStarters: awayAiPrep.rawStarters,
      fullClubSquad: awayAiPrep.fullClubSquad,
      conditionMap: workingConditions,
      competition: 'league',
      round: nextRound,
      isShortRest: false,
      outcome:
        res.awayGoals > res.homeGoals
          ? 'W'
          : res.awayGoals < res.homeGoals
            ? 'L'
            : 'D',
      goalDiff: res.awayGoals - res.homeGoals,
      cleanSheet: res.homeGoals === 0,
      result: res,
    });
    roundResults.push(res);
    return { ...fixture, played: true, result: res };
  });

  const { standings, allPlayerStats } = applyRoundResults(
    season.standings,
    roundResults,
    clubsById,
    season.allPlayerStats,
    USER_CLUB_ID,
  );

  const syncedOtherLeagues = advanceOtherLeaguesToProgress(
    season.otherLeagues ??
      createOtherLeaguesState(season.leagueId, excludeIds, Math.random, 16),
    nextRound,
    season.totalRounds,
    Math.random,
    excludeIds,
    workingConditions,
  );

  const leagueSpotlightPatch = recordCompletedSpotlightMatch(
    season,
    halftime.spotlightInfo,
  );

  let nextSeason: SeasonState = {
    ...season,
    ...leagueSpotlightPatch,
    clubs: updatedClubs,
    fixtures: updatedFixtures,
    currentRound: nextRound,
    nextMatchTactic: null,
    nextMatchGambit: null,
    standings,
    otherLeagues: syncedOtherLeagues,
    lastUserMatch: userMatchResult,
    liveHalftime: null,
    userMatchHistory: [...season.userMatchHistory, userMatchResult],
    allPlayerStats,
    achievementTrackers: updateTrackersForUserMatch(
      season.achievementTrackers,
      userMatchResult,
    ),
    playerConditions: workingConditions,
  };

  const postCond = applyPostUserMatchConditionAndEvents({
    season: nextSeason,
    workingConditions,
    formation: restoredFormation,
    tactic: halftime.userTacticAtKickoff,
    managerTraitId: state.manager.traitId,
    starters: kickoffStarters,
    bench: kickoffBench,
    savedStarters: restoredStarters,
    userMatchResult,
    competition: 'league',
    round: nextRound,
    isShortRest: false,
    teamName: state.userClub.name,
    managerName: state.manager.name,
    allowEventTrigger: true,
    isStoryMode: Boolean(state.storyMode),
    dynasty: state.dynasty,
    isSmallClub: state.clubTier === 'small',
    dynastyUsedCommercialIds: state.dynasty?.usedCommercialEventIds ?? [],
    liveSubs: halftime.liveSubs,
    interventionImpacts,
    tacticTrace,
    playerTactics: state.playerTactics,
  });

  nextSeason = mergePostMatchUpdatesToSeason(nextSeason, postCond);

  nextSeason = syncCupAfterRound({
    season: nextSeason,
    formation: restoredFormation,
    tactic: nextSeason.defaultTactic,
    managerTraitId: state.manager.traitId,
    starters: filledStarters,
    bench: filledBench,
    autoResolveUserMatches: false,
    rawStarters: restoredStarters,
    rawBench: restoredBench,
    teamName: state.userClub.name,
    managerName: state.manager.name,
    allowEventTrigger: false,
    playerTactics: state.playerTactics,
    teamStyle: state.teamStyle,
  });

  const trigger = checkTransferWindowTrigger(
    nextSeason.currentRound,
    nextSeason.transferWindows,
    nextSeason.transferMarket.completedWindows,
  );
  if (trigger) {
    nextSeason = openTransferAndMidSeasonCoach({
      season: nextSeason,
      formation: restoredFormation,
      starters: restoredStarters,
      bench: restoredBench,
      windowIndex: trigger.windowIndex,
      triggerRound: trigger.triggerRound,
      userRank: getUserRank(nextSeason.standings, USER_CLUB_ID),
      allowedLeagueIds: state.draftLeaguePool,
      storyMode: state.storyMode,
    });
  }

  return finalizeSeasonIfEnded({
    ...state,
    formation: restoredFormation,
    starters: restoredStarters,
    bench: restoredBench,
    season: nextSeason,
    ...(trigger && state.storyMode
      ? {
          storyMode: {
            ...state.storyMode,
            signingsThisWindow: 0,
          },
        }
      : {}),
  });
}

function openTransferWindowWithIncomingOffers(params: {
  season: SeasonState;
  formation: FormationId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  windowIndex: number;
  triggerRound: number;
  userRank: number;
  allowedLeagueIds?: LeagueId[];
  storyMode?: StoryModeRuntimeState | null;
  options?: { isUclSpecial?: boolean; championBonusActive?: boolean };
}) {
  const {
    season,
    starters,
    bench,
    windowIndex,
    triggerRound,
    userRank,
    storyMode,
    options,
  } = params;
  const ffpPolicy = getWinterFfpPolicy(season.budgetState, Boolean(storyMode));
  const ffpEmbargoActive = !ffpPolicy.cashBuyAllowed;
  const maxAttemptsOverride = ffpPolicy.maxAcquisitions;

  const specials = generateWinterMarketSpecials({
    season,
    formation: params.formation,
    starters,
    bench,
    userRank,
    storyMode,
  });

  const excludedNfsIds = new Set<string>([
    ...specials.winterBargainPool.map((b) => b.player.id),
    ...specials.winterLoanPool.map((l) => l.player.id),
  ]);
  const winterNfs = generateWindowNfsMap({
    season,
    isWinter: true,
    storyMode,
    excludedPlayerIds: excludedNfsIds,
  });

  return createOpenTransferState(
    windowIndex,
    triggerRound,
    userRank,
    season.transferMarket,
    {
      ...options,
      incomingOffers: [],
      maxAttemptsOverride,
      ffpEmbargoActive,
      winterBargainPool: specials.winterBargainPool,
      winterLoanPool: specials.winterLoanPool,
      winterScoutTargets: specials.winterScoutTargets,
      winterMegaOffer: specials.winterMegaOffer,
      nfsPlayerIds: winterNfs.nfsPlayerIds,
      nfsReasonByPlayerId: winterNfs.nfsReasonByPlayerId,
    },
  );
}

function openTransferAndMidSeasonCoach(params: {
  season: SeasonState;
  formation: FormationId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  windowIndex: number;
  triggerRound: number;
  userRank: number;
  allowedLeagueIds?: LeagueId[];
  storyMode?: StoryModeRuntimeState | null;
  options?: { isUclSpecial?: boolean; championBonusActive?: boolean };
}): SeasonState {
  const { season, windowIndex, options } = params;
  const transferMarket = openTransferWindowWithIncomingOffers(params);
  let nextStaffCoach = season.staffCoach;
  // Single winter window (19R for 20-team / 17R for 18-team) has windowIndex === 1 (same timing as halfway staff coach)
  if (
    windowIndex === 1 &&
    !options?.isUclSpecial &&
    !season.staffCoach?.completed &&
    !season.staffCoach?.pendingSelection
  ) {
    const offeredCoachIds = rollMidSeasonStaffCoachOffers({
      activeTactic: season.defaultTactic,
    });
    nextStaffCoach = {
      ...(season.staffCoach ?? createInitialStaffCoachState()),
      offeredCoachIds,
      pendingSelection: true,
    };
  }
  let nextAcademyYouth = season.academyYouth;
  let nextAcademyGrowthEvents = season.academyGrowthEvents;
  let nextAcademyMidseasonCheckDone = season.academyMidseasonCheckDone;
  if (
    windowIndex === 1 &&
    !options?.isUclSpecial &&
    !params.storyMode &&
    !season.academyMidseasonCheckDone &&
    (season.academyYouth?.length ?? 0) > 0
  ) {
    const midRes = evaluateMidseasonAcademyGrowth({
      academyYouth: season.academyYouth!,
      seasonNumber: season.seasonNumber ?? 1,
      round: params.triggerRound,
    });
    nextAcademyYouth = midRes.nextAcademyYouth;
    nextAcademyGrowthEvents = [
      ...midRes.events,
      ...(season.academyGrowthEvents ?? []),
    ].slice(0, 24);
    nextAcademyMidseasonCheckDone = true;
  }
  const shouldOpenMidSeasonReview = Boolean(
    windowIndex === 1 &&
      !options?.isUclSpecial &&
      !season.midSeasonReviewShown,
  );
  return {
    ...season,
    transferMarket,
    ...(shouldOpenMidSeasonReview ? { pendingMidSeasonReview: true } : {}),
    ...(nextStaffCoach ? { staffCoach: nextStaffCoach } : {}),
    ...(nextAcademyYouth !== undefined ? { academyYouth: nextAcademyYouth } : {}),
    ...(nextAcademyGrowthEvents !== undefined
      ? { academyGrowthEvents: nextAcademyGrowthEvents }
      : {}),
    ...(nextAcademyMidseasonCheckDone !== undefined
      ? { academyMidseasonCheckDone: nextAcademyMidseasonCheckDone }
      : {}),
  };
}

function executeBidirectionalTrade(params: {
  state: GameState;
  partnerClub: Club;
  partnerLeagueId: LeagueId;
  userSentSlots: { area: 'starter' | 'bench'; index: number }[];
  aiTargetPlayers: Player[];
  aiFillerPlayers: Player[];
  acceptanceChance: number;
  gmReaction: string;
  isIncomingOffer: boolean;
  acceptedIncomingOfferId?: string;
  nextAttempts: number;
  cashOfferM?: number;
}): GameState {
  const {
    state,
    partnerClub,
    partnerLeagueId,
    userSentSlots,
    aiTargetPlayers,
    aiFillerPlayers,
    acceptanceChance,
    gmReaction,
    isIncomingOffer,
    acceptedIncomingOfferId,
    nextAttempts,
    cashOfferM = 0,
  } = params;
  const season = state.season;
  if (!season) return state;
  const tm = season.transferMarket;

  const userSentPlayers: Player[] = [];
  for (const slot of userSentSlots) {
    const p =
      slot.area === 'starter'
        ? state.starters[slot.index]
        : state.bench[slot.index];
    if (!p) return state;
    userSentPlayers.push(p);
  }

  const allIncomingRaw = [...aiTargetPlayers, ...aiFillerPlayers];
  if (userSentPlayers.length !== allIncomingRaw.length || userSentPlayers.length === 0) {
    return state;
  }

  // Re-tag club & league metadata cleanly while keeping exact Player ID for cumulative stats
  const allIncomingForUser: Player[] = allIncomingRaw.map((p) => ({
    ...p,
    club: state.userClub.name,
    leagueId: season.leagueId,
    formerClubs: appendFormerClubOnTransfer(p, state.userClub.name),
  }));
  const allSentForPartner: Player[] = userSentPlayers.map((p) => ({
    ...stripAwakeningForOtherClub(p),
    club: partnerClub.name,
    leagueId: partnerLeagueId,
    formerClubs: appendFormerClubOnTransfer(p, partnerClub.name),
  }));

  // 1) Update user starters & bench (exact 16-player Option 3 invariant)
  const nextStarters = [...state.starters];
  const nextBench = [...state.bench];
  userSentSlots.forEach((slot, idx) => {
    const incoming = allIncomingForUser[idx];
    if (slot.area === 'starter') nextStarters[slot.index] = incoming;
    else nextBench[slot.index] = incoming;
  });

  const nextFilledStarters = nextStarters.filter((p): p is Player => p !== null);
  const incomingIds = new Set(allIncomingRaw.map((p) => p.id));
  const sentIds = new Set(userSentPlayers.map((p) => p.id));

  // 2) Update departedPlayerIds (keep both incoming & sent players so neither ever re-spawns via depth pool on their original club)
  const nextDepartedPlayerIds = Array.from(
    new Set([
      ...(season.departedPlayerIds ?? []),
      ...allIncomingRaw.map((p) => p.id),
      ...userSentPlayers.map((p) => p.id),
    ]),
  );

  // 3) 100% Bidirectional AI Club Roster Sync (0 world duplicates across 5 leagues + UCL)
  //    Re-optimize partner club's Best XI so traded-in starter-grade players immediately start in indices 0..10.
  const nextAiRosters: Record<string, Player[]> = {};
  let partnerPrevRoster: Player[] | null = null;
  let partnerNextRoster: Player[] | null = null;
  for (const [cid, roster] of Object.entries(season.aiRosters)) {
    // Scrub any moved IDs from every club first to guarantee zero duplicates
    let cleaned = roster.filter(
      (p) => !incomingIds.has(p.id) && !sentIds.has(p.id),
    );
    if (partnerLeagueId === season.leagueId && cid === partnerClub.id) {
      partnerPrevRoster = roster;
      cleaned = reoptimizeAiClubRoster({
        roster: [...cleaned, ...allSentForPartner],
        formation: partnerClub.formation,
      });
      partnerNextRoster = cleaned;
    }
    nextAiRosters[cid] = cleaned;
  }

  const nextClubs =
    partnerLeagueId === season.leagueId && partnerPrevRoster && partnerNextRoster
      ? season.clubs.map((c) =>
          c.id === partnerClub.id
            ? adjustAiClubRatingsForRosterChange(
                c,
                partnerPrevRoster!,
                partnerNextRoster!,
              )
            : c,
        )
      : season.clubs;

  const nextOtherLeagues: SeasonState['otherLeagues'] = {
    ...season.otherLeagues,
  };
  for (const lid of Object.keys(nextOtherLeagues) as LeagueId[]) {
    const ol = nextOtherLeagues[lid];
    if (!ol || !ol.aiRosters) continue;
    const updatedOlRosters: Record<string, Player[]> = {};
    let olPrevPartner: Player[] | null = null;
    let olNextPartner: Player[] | null = null;
    for (const [cid, roster] of Object.entries(ol.aiRosters)) {
      let cleaned = roster.filter(
        (p) => !incomingIds.has(p.id) && !sentIds.has(p.id),
      );
      if (lid === partnerLeagueId && cid === partnerClub.id) {
        olPrevPartner = roster;
        cleaned = reoptimizeAiClubRoster({
          roster: [...cleaned, ...allSentForPartner],
          formation: partnerClub.formation,
        });
        olNextPartner = cleaned;
      }
      updatedOlRosters[cid] = cleaned;
    }
    const updatedOlClubs =
      lid === partnerLeagueId && olPrevPartner && olNextPartner
        ? ol.clubs.map((c) =>
            c.id === partnerClub.id
              ? adjustAiClubRatingsForRosterChange(
                  c,
                  olPrevPartner!,
                  olNextPartner!,
                )
              : c,
          )
        : ol.clubs;
    nextOtherLeagues[lid] = {
      ...ol,
      clubs: updatedOlClubs,
      aiRosters: updatedOlRosters,
    };
  }

  // 4) Cumulative Stats Continuity & 🔄 트레이드 Transfer History on BOTH sides
  const transferComp: 'league' | 'ucl' = tm.isUclSpecial ? 'ucl' : 'league';
  const windowLabel = tm.isUclSpecial
    ? 'UCL 특별 트레이드'
    : `${tm.windowIndex}차 이적시장 (${season.currentRound}R)`;

  const userClubMeta = {
    id: USER_CLUB_ID,
    name: state.userClub.name,
    shortName: state.userClub.shortName,
    primaryColor: state.userClub.primaryColor,
    secondaryColor: state.userClub.secondaryColor,
  };
  const partnerClubMeta = {
    id: partnerClub.id,
    name: partnerClub.name,
    shortName: partnerClub.shortName,
    primaryColor: partnerClub.primaryColor,
    secondaryColor: partnerClub.secondaryColor,
  };

  const isUclWindow = transferComp === 'ucl';
  const leagueRegForTransfer: ('league' | 'cup' | 'ucl')[] = isUclWindow
    ? []
    : ['league'];
  const cupRegForTransfer: ('league' | 'cup' | 'ucl')[] =
    !isUclWindow && season.cup && !season.cup.completed ? ['cup'] : [];
  const uclRegForTransfer: ('league' | 'cup' | 'ucl')[] = season.ucl
    ? ['ucl']
    : [];

  let nextStats = { ...season.allPlayerStats };
  let nextCupStats = { ...season.cupPlayerStats };
  let nextUclStats = { ...season.uclPlayerStats };
  const partnerOtherStats =
    partnerLeagueId !== season.leagueId
      ? nextOtherLeagues?.[partnerLeagueId]?.playerStats
      : undefined;
  let updatedPartnerOtherStats = partnerOtherStats
    ? { ...partnerOtherStats }
    : null;

  for (const incomingPlayer of allIncomingRaw) {
    const rec: PlayerTransferRecord = {
      fromClubId: partnerClub.id,
      fromClubName: partnerClub.name,
      toClubId: USER_CLUB_ID,
      toClubName: state.userClub.name,
      round: season.currentRound,
      competition: transferComp,
      type: 'trade',
      counterpartyClub: partnerClub.name,
      windowLabel,
    };
    const otherLeaguePrior =
      updatedPartnerOtherStats?.[incomingPlayer.id] ??
      updatedPartnerOtherStats?.[`user::${incomingPlayer.id}`] ??
      null;
    if (updatedPartnerOtherStats) {
      delete updatedPartnerOtherStats[incomingPlayer.id];
      delete updatedPartnerOtherStats[`user::${incomingPlayer.id}`];
    }
    // Scrub from any other background league stats maps as well so cross-league stats are never double-merged
    for (const lid of Object.keys(nextOtherLeagues) as LeagueId[]) {
      const ol = nextOtherLeagues[lid];
      if (!ol?.playerStats) continue;
      if (
        ol.playerStats[incomingPlayer.id] ||
        ol.playerStats[`user::${incomingPlayer.id}`]
      ) {
        const cleanedOlStats = { ...ol.playerStats };
        delete cleanedOlStats[incomingPlayer.id];
        delete cleanedOlStats[`user::${incomingPlayer.id}`];
        nextOtherLeagues[lid] = {
          ...ol,
          playerStats: cleanedOlStats,
        };
      }
    }
    nextStats = applyPlayerTransferToStatsEntry({
      sourceMap: nextStats,
      player: incomingPlayer,
      toClub: userClubMeta,
      isToUser: true,
      record: rec,
      mapCompetition: 'league',
      registerCompetitions: leagueRegForTransfer,
      seedFromStats: otherLeaguePrior,
    });
    nextCupStats = applyPlayerTransferToStatsEntry({
      sourceMap: nextCupStats,
      player: incomingPlayer,
      toClub: userClubMeta,
      isToUser: true,
      record: rec,
      mapCompetition: 'cup',
      registerCompetitions: cupRegForTransfer,
    });
    if (season.ucl) {
      nextUclStats = applyPlayerTransferToStatsEntry({
        sourceMap: nextUclStats,
        player: incomingPlayer,
        toClub: userClubMeta,
        isToUser: true,
        record: rec,
        mapCompetition: 'ucl',
        registerCompetitions: uclRegForTransfer,
      });
    }
  }

  for (const sentPlayer of userSentPlayers) {
    const rec: PlayerTransferRecord = {
      fromClubId: USER_CLUB_ID,
      fromClubName: state.userClub.name,
      toClubId: partnerClub.id,
      toClubName: partnerClub.name,
      round: season.currentRound,
      competition: transferComp,
      type: 'trade',
      counterpartyClub: partnerClub.name,
      windowLabel,
    };
    const userPriorStats =
      nextStats[sentPlayer.id] ?? nextStats[`user::${sentPlayer.id}`] ?? null;
    if (updatedPartnerOtherStats && partnerLeagueId !== season.leagueId) {
      updatedPartnerOtherStats = applyPlayerTransferToStatsEntry({
        sourceMap: updatedPartnerOtherStats,
        player: sentPlayer,
        toClub: partnerClubMeta,
        isToUser: false,
        record: rec,
        mapCompetition: 'league',
        registerCompetitions: leagueRegForTransfer,
        seedFromStats: userPriorStats,
      });
      // Remove from user league stats map since prior stats were migrated to partner's league map
      delete nextStats[sentPlayer.id];
      delete nextStats[`user::${sentPlayer.id}`];
    } else {
      nextStats = applyPlayerTransferToStatsEntry({
        sourceMap: nextStats,
        player: sentPlayer,
        toClub: partnerClubMeta,
        isToUser: false,
        record: rec,
        mapCompetition: 'league',
        registerCompetitions: leagueRegForTransfer,
      });
    }
    nextCupStats = applyPlayerTransferToStatsEntry({
      sourceMap: nextCupStats,
      player: sentPlayer,
      toClub: partnerClubMeta,
      isToUser: false,
      record: rec,
      mapCompetition: 'cup',
      registerCompetitions: cupRegForTransfer,
    });
    if (season.ucl) {
      nextUclStats = applyPlayerTransferToStatsEntry({
        sourceMap: nextUclStats,
        player: sentPlayer,
        toClub: partnerClubMeta,
        isToUser: false,
        record: rec,
        mapCompetition: 'ucl',
        registerCompetitions: uclRegForTransfer,
      });
    }
  }

  if (
    updatedPartnerOtherStats &&
    nextOtherLeagues &&
    partnerLeagueId !== season.leagueId &&
    nextOtherLeagues[partnerLeagueId]
  ) {
    nextOtherLeagues[partnerLeagueId] = {
      ...nextOtherLeagues[partnerLeagueId]!,
      playerStats: updatedPartnerOtherStats,
    };
  }

  // 5) Sync UCL rosters & user UCL ratings if UCL is active
  let nextUcl = season.ucl;
  if (nextUcl) {
    const nextUclAiRosters: Record<string, Player[]> = {};
    let uclPrevPartner: Player[] | null = null;
    let uclNextPartner: Player[] | null = null;
    for (const [cid, roster] of Object.entries(nextUcl.aiRosters)) {
      if (cid === USER_CLUB_ID) continue;
      let cleaned = roster.filter(
        (p) => !incomingIds.has(p.id) && !sentIds.has(p.id),
      );
      if (cid === partnerClub.id) {
        uclPrevPartner = roster;
        cleaned = reoptimizeAiClubRoster({
          roster: [...cleaned, ...allSentForPartner],
          formation: partnerClub.formation,
        });
        uclNextPartner = cleaned;
      }
      nextUclAiRosters[cid] = cleaned;
    }
    nextUclAiRosters[USER_CLUB_ID] = nextFilledStarters.slice(0, 11);

    const { ratings: ratingsAfter } = computeUserChemAndRatings({
      userClubName: state.userClub.name,
      formation: state.formation,
      starters: nextFilledStarters,
      tactic: season.defaultTactic,
      managerTraitId: state.manager.traitId,
      season,
    });
    nextUcl = {
      ...nextUcl,
      aiRosters: nextUclAiRosters,
      clubs: nextUcl.clubs.map((c) => {
        if (c.id === USER_CLUB_ID) {
          return {
            ...c,
            formation: state.formation,
            defaultTactic: season.defaultTactic,
            att: ratingsAfter.att,
            mid: ratingsAfter.mid,
            def: ratingsAfter.def,
          };
        }
        if (c.id === partnerClub.id && uclPrevPartner && uclNextPartner) {
          return adjustAiClubRatingsForRosterChange(c, uclPrevPartner, uclNextPartner);
        }
        return c;
      }),
    };
  }

  // 6) Prune injuryAutoReturns for any traded-out players so ghosts never return
  const nextInjuryAutoReturns = (season.injuryAutoReturns ?? []).filter(
    (entry) =>
      !sentIds.has(entry.injuredPlayerId) &&
      !(entry.replacementPlayerId && sentIds.has(entry.replacementPlayerId)),
  );

  // 6b) Update Story Mode transferPoolClubs & UCL R16 prepared rosters first so rolledClubs reflects live foreign era rosters
  let nextStoryMode = state.storyMode;
  if (state.storyMode) {
    const incomingIdSet = new Set(allIncomingRaw.map((p) => p.id));
    const updatedTransferPool = state.storyMode.transferPoolClubs.map((entry) => {
      if (entry.club.id !== partnerClub.id) return entry;
      const updatedRoster = [
        ...entry.roster.filter((p) => !incomingIdSet.has(p.id)),
        ...userSentPlayers.map((p) => ({
          ...p,
          club: entry.club.name,
          leagueId: entry.leagueId,
        })),
      ];
      const optimized = reoptimizeAiClubRoster({
        roster: updatedRoster,
        formation: entry.club.formation,
        managerTraitId: entry.club.manager?.traitId ?? null,
      });
      const updatedClub = adjustAiClubRatingsForRosterChange(
        entry.club,
        entry.roster,
        optimized,
      );
      return {
        ...entry,
        club: updatedClub,
        roster: optimized,
      };
    });

    let updatedUclR16 = state.storyMode.uclR16Prepared;
    if (updatedUclR16) {
      const updatedUclAiRosters = { ...updatedUclR16.aiRosters };
      const partnerEntry = updatedTransferPool.find(
        (c) => c.club.id === partnerClub.id,
      );
      if (partnerEntry && updatedUclAiRosters[partnerClub.id]) {
        updatedUclAiRosters[partnerClub.id] = partnerEntry.roster;
      }
      // Also strip any newly signed user players from all other UCL R16 rosters
      for (const [cid, list] of Object.entries(updatedUclAiRosters)) {
        if (cid === partnerClub.id) continue;
        if (list.some((p) => incomingIdSet.has(p.id))) {
          updatedUclAiRosters[cid] = list.filter((p) => !incomingIdSet.has(p.id));
        }
      }
      updatedUclR16 = {
        ...updatedUclR16,
        clubs: updatedUclR16.clubs.map((c) => {
          const matched = updatedTransferPool.find((t) => t.club.id === c.id);
          return matched ? matched.club : c;
        }),
        aiRosters: updatedUclAiRosters,
      };
    }

    nextStoryMode = {
      ...state.storyMode,
      signingsThisWindow: state.storyMode.signingsThisWindow + 1,
      transferPoolClubs: updatedTransferPool,
      uclR16Prepared: updatedUclR16,
    };
  }

  // 7) Update rolledClubs squads (rebuild partner club's 16-man squad so new arrivals & bench promotions reflect immediately)
  const postTradeOwnedIds = new Set<string>([
    ...nextStarters.filter((p): p is Player => p !== null).map((p) => p.id),
    ...nextBench.filter((p): p is Player => p !== null).map((p) => p.id),
  ]);
  const postTradeExcludeIds = new Set<string>([
    ...postTradeOwnedIds,
    ...nextDepartedPlayerIds,
  ]);

  const nextRolledClubs = tm.rolledClubs.map((offer) => {
    if (offer.isLegendSlot || !offer.club || offer.leagueId === 'LEGEND') {
      return offer;
    }
    if (offer.club.id === partnerClub.id) {
      const storyPoolRoster = nextStoryMode?.transferPoolClubs.find(
        (c) => c.club.id === partnerClub.id,
      )?.roster;
      const updatedLiveRoster =
        partnerLeagueId === season.leagueId
          ? nextAiRosters[partnerClub.id] ?? storyPoolRoster
          : storyPoolRoster ??
            nextOtherLeagues?.[partnerLeagueId]?.aiRosters?.[partnerClub.id];
      const rebuiltSquad = buildTransferClubSquad({
        club: offer.club,
        leagueId: offer.leagueId,
        ownedIds: postTradeOwnedIds,
        excludeIds: postTradeExcludeIds,
        aiRoster: updatedLiveRoster,
        clubRank: offer.clubRank,
        leagueSize: offer.leagueSize,
        currentRound: season.currentRound,
        totalRounds: season.totalRounds,
        windowIndex: tm.windowIndex,
        userRank: getUserRank(season.standings, USER_CLUB_ID),
        userLeagueSize: season.standings.length || 20,
        allPlayerStats: nextStats,
        isUserLeague: offer.leagueId === season.leagueId,
        championBonusActive: Boolean(tm.championBonusActive),
        strictRosterOnly: Boolean(state.storyMode),
      });
      return {
        ...offer,
        squad: rebuiltSquad,
        clubNeeds: analyzeClubPositionNeeds(rebuiltSquad.map((s) => s.player)),
      };
    }
    const filteredSquad = offer.squad.filter((t) => !incomingIds.has(t.player.id));
    return { ...offer, squad: filteredSquad };
  });

  // 8) Update incomingOffers status (mark accepted & invalidate conflicting pending offers)
  const nextIncomingOffers = (tm.incomingOffers ?? []).map((off) => {
    if (acceptedIncomingOfferId && off.id === acceptedIncomingOfferId) {
      return { ...off, status: 'accepted' as const };
    }
    if (off.status !== 'pending') return off;
    const conflictsUser = off.userRequestedPlayers.some((p) => sentIds.has(p.id));
    const conflictsAi = off.aiOffersPlayers.some((p) => incomingIds.has(p.id));
    if (conflictsUser || conflictsAi) {
      return { ...off, status: 'rejected' as const };
    }
    return off;
  });

  const safeCashOfferM =
    !isIncomingOffer && cashOfferM > 0 && season.budgetState
      ? Math.min(Math.round(cashOfferM), season.budgetState.transferCashM)
      : 0;
  const nextBudgetState =
    safeCashOfferM > 0 && season.budgetState
      ? deductTransferCash(season.budgetState, safeCashOfferM)
      : season.budgetState;

  const sentNames = userSentPlayers.map((p) => p.name).join(' + ');
  const recNames = allIncomingRaw.map((p) => p.name).join(' + ');
  const cashTag = safeCashOfferM > 0 ? ` + €${safeCashOfferM}M` : '';

  const nextTradeHistory = [
    ...(tm.tradeHistory ?? []),
    {
      windowIndex: tm.windowIndex,
      round: season.currentRound,
      partnerClubName: partnerClub.name,
      sentPlayers: userSentPlayers,
      receivedPlayers: allIncomingRaw,
      ...(safeCashOfferM > 0 ? { cashOfferM: safeCashOfferM } : {}),
      acceptanceChance,
      isIncomingOffer,
    },
  ];

  // Keep legacy transfer history populated with the headline pair for season summary compatibility
  const nextHistory = [
    ...tm.history,
    {
      windowIndex: tm.windowIndex,
      round: season.currentRound,
      outPlayer: userSentPlayers[0],
      inPlayer: aiTargetPlayers[0],
      marketValueM: Math.round(aiTargetPlayers[0].ovr),
      successChance: acceptanceChance,
    },
  ];

  const prevTrackers =
    season.achievementTrackers ?? createInitialTrackers();
  const nextTrackers: SeasonAchievementTrackers = {
    ...prevTrackers,
    signedUnder20PctSuccess:
      prevTrackers.signedUnder20PctSuccess ||
      (!isIncomingOffer && acceptanceChance > 0 && acceptanceChance <= 20),
  };

  const effectiveNextAttempts = nextAttempts;

  // v10.3.0: Assign adaptation period to newly arrived trade players & prune departed players
  const incomingAdaptDuration = isUclWindow
    ? UCL_TRANSFER_ADAPTATION_MATCHES
    : REGULAR_TRANSFER_ADAPTATION_MATCHES;
  const nextPlayerAdaptationMatches: Record<string, number> = {
    ...season.playerAdaptationMatches,
  };
  for (const pid of sentIds) {
    delete nextPlayerAdaptationMatches[pid];
  }
  for (const p of allIncomingRaw) {
    nextPlayerAdaptationMatches[p.id] = incomingAdaptDuration;
  }

  const nextFocusedIds = (season.focusedDevelopmentPlayerIds ?? []).filter(
    (id) => !sentIds.has(id),
  );
  const nextPremonitions: Record<string, AwakeningPremonitionRecord> = {
    ...season.awakeningPremonitions,
  };
  const nextAwakeningProgress: Record<string, number> = {
    ...season.awakeningProgressByPlayerId,
  };
  for (const pid of sentIds) {
    delete nextPremonitions[pid];
    delete nextAwakeningProgress[pid];
  }

  // v11.2.0 + v11.4.0: Track departed user players, rival betrayals & squad continuity/churn
  let nextDynastyForTrade = state.dynasty;
  let nextSeasonBetrayals = season.rivalBetrayalEvents;
  let nextSeasonTurnoverCount = season.seasonTurnoverCount ?? 0;
  let nextDepartedCorePlayers: DepartedCorePlayerRecord[] = [
    ...(season.departedCorePlayers ?? []),
  ];
  if (!state.storyMode && userSentPlayers.length > 0) {
    const curSeasonNum = (season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1) as DynastySeasonNumber;
    const baseDyn =
      state.dynasty ??
      createInitialDynastyState(state.draftLeaguePool, [
        ...state.starters,
        ...state.bench,
      ]);
    const originalIdSet = new Set<string>([
      ...(baseDyn.originalSquadIds ?? []),
      ...(season.seasonOriginalSquadIds ?? []),
    ]);
    const nextFormer = { ...baseDyn.formerUserPlayers };
    const newBetrayals: RivalBetrayalTransferEvent[] = [];
    const movedToRival = isRivalClub({
      club: partnerClub,
      clubLeagueId: partnerLeagueId,
      userLeagueId: season.leagueId,
      userLeagueStandings: season.standings,
    });
    nextSeasonTurnoverCount += userSentPlayers.length;
    for (const sp of userSentPlayers) {
      const isOrig = originalIdSet.has(sp.id);
      if (
        (isOrig || Boolean(sp.awakening) || sp.ovr >= 85) &&
        !nextDepartedCorePlayers.some((d) => d.playerId === sp.id)
      ) {
        nextDepartedCorePlayers.push({
          playerId: sp.id,
          name: sp.name,
          position: sp.position,
          ovr: sp.ovr,
          wasOriginal: isOrig,
          wasAwakened: Boolean(sp.awakening),
          departureKind: 'trade',
          round: Math.max(1, season.currentRound),
        });
      }
      const rec = buildFormerUserPlayerRecord({
        player: sp,
        departedSeason: curSeasonNum,
        departureType: 'trade',
        combinedStats: season.allPlayerStats,
        cumulativeStats: baseDyn.cumulativeUserClubStats,
        wonTrophyWithUser: baseDyn.seasonSnapshots.some((sn) => sn.trophies.length > 0),
        youthGraduateIds: baseDyn.youthGraduateIds,
        initialDestinationClubName: partnerClub.name,
      });
      nextFormer[sp.id] = rec;
      if (
        movedToRival &&
        isWorthyRivalBetrayal({
          playerOvr: sp.ovr,
          formerRecord: rec,
          transferKind: 'trade',
        })
      ) {
        newBetrayals.push({
          id: `betrayal-trade-s${curSeasonNum}-r${season.currentRound}-${sp.id}`,
          playerId: sp.id,
          playerName: sp.name,
          position: sp.position,
          ovr: sp.ovr,
          age: getPlayerAge(sp),
          fromClubName: state.userClub.name,
          toClubName: partnerClub.name,
          toClubPrimaryColor: partnerClub.primaryColor,
          toLeagueId: partnerLeagueId,
          transferKind: 'trade',
          feeM: 0,
          formerRecord: rec,
          round: Math.max(1, season.currentRound),
          seasonNumber: curSeasonNum,
          occurredPhase: 'mid_season',
          occurredRound: Math.max(1, season.currentRound),
        });
      }
    }
    nextSeasonBetrayals = [
      ...newBetrayals,
      ...(season.rivalBetrayalEvents ?? []),
    ].slice(0, 8);
    nextDynastyForTrade = {
      ...baseDyn,
      formerUserPlayers: nextFormer,
      rivalBetrayalEvents: [
        ...newBetrayals,
        ...(baseDyn.rivalBetrayalEvents ?? []),
      ].slice(0, 10),
    };
  }

  return {
    ...state,
    ...(nextStoryMode ? { storyMode: nextStoryMode } : {}),
    ...(nextDynastyForTrade !== state.dynasty ? { dynasty: nextDynastyForTrade } : {}),
    starters: nextStarters,
    bench: nextBench,
    season: {
      ...season,
      clubs: nextClubs,
      ...(nextBudgetState ? { budgetState: nextBudgetState } : {}),
      aiRosters: nextAiRosters,
      otherLeagues: nextOtherLeagues,
      departedPlayerIds: nextDepartedPlayerIds,
      seasonTurnoverCount: nextSeasonTurnoverCount,
      departedCorePlayers: nextDepartedCorePlayers.slice(-16),
      allPlayerStats: nextStats,
      cupPlayerStats: nextCupStats,
      ucl: nextUcl,
      uclPlayerStats: nextUclStats,
      injuryAutoReturns: nextInjuryAutoReturns,
      focusedDevelopmentPlayerIds: nextFocusedIds,
      awakeningPremonitions: nextPremonitions,
      awakeningProgressByPlayerId: nextAwakeningProgress,
      playerAdaptationMatches: nextPlayerAdaptationMatches,
      achievementTrackers: nextTrackers,
      ...(nextSeasonBetrayals ? { rivalBetrayalEvents: nextSeasonBetrayals } : {}),
      transferMarket: {
        ...tm,
        attemptsRemaining: effectiveNextAttempts,
        attemptedPlayerIds: [
          ...tm.attemptedPlayerIds,
          ...aiTargetPlayers.map((p) => p.id),
        ],
        signedPlayerIds: [
          ...tm.signedPlayerIds,
          ...allIncomingRaw.map((p) => p.id),
        ],
        rolledClubs: nextRolledClubs,
        incomingOffers: nextIncomingOffers,
        history: nextHistory,
        tradeHistory: nextTradeHistory,
        lastOfferResult: {
          success: true,
          isTrade: true,
          targetPlayer: aiTargetPlayers[0],
          outPlayer: userSentPlayers[0],
          sentPlayers: userSentPlayers,
          receivedPlayers: allIncomingRaw,
          probability: acceptanceChance,
          marketValueM: safeCashOfferM,
          gmReaction,
          message: `🔄 트레이드 성사! [${partnerClub.name}] ${recNames} 합류 ↔ ${sentNames}${cashTag} 이적 완료!`,
        },
      },
    },
  };
}

function coreGameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_NEW_CAREER': {
      const fresh = createInitialState();
      const preservedClub = normalizeClubProfile(state.userClub);
      const preservedName = state.manager.name.trim() || DEFAULT_MANAGER_NAME;
      const preservedAvatar = normalizeManagerAvatar(state.manager.avatar);
      return {
        ...fresh,
        phase: 'setup',
        userClub: preservedClub,
        manager: {
          ...fresh.manager,
          name: preservedName,
          avatar: preservedAvatar,
        },
      };
    }

    case 'SELECT_CLUB_TIER': {
      if (state.phase !== 'setup' && state.phase !== 'manager_roulette') return state;
      return { ...state, clubTier: action.payload.tier };
    }

    case 'CLUB_BUSINESS':
      return clubBusinessReducer(state, action.payload);

    case 'PROCEED_TO_MANAGER_ROULETTE': {
      return {
        ...state,
        phase: 'manager_roulette',
      };
    }

    case 'BACK_TO_CLUB_SETUP': {
      return {
        ...state,
        phase: 'setup',
      };
    }

    case 'GO_TO_MANAGER_ROULETTE': {
      const fresh = createInitialState();
      const preservedClub = normalizeClubProfile(state.userClub);
      const preservedName = state.manager.name.trim() || DEFAULT_MANAGER_NAME;
      const preservedAvatar = normalizeManagerAvatar(state.manager.avatar);
      return {
        ...fresh,
        phase: 'manager_roulette',
        userClub: preservedClub,
        manager: {
          ...fresh.manager,
          name: preservedName,
          avatar: preservedAvatar,
        },
      };
    }

    case 'APPLY_USER_PROFILE': {
      const cleanClub = normalizeClubProfile(action.payload.clubProfile);
      const cleanManagerName =
        action.payload.managerName.trim().slice(0, 14) || DEFAULT_MANAGER_NAME;
      const cleanAvatar = normalizeManagerAvatar(action.payload.managerAvatar);
      saveActiveUserProfile({
        clubProfile: cleanClub,
        managerName: cleanManagerName,
        managerAvatar: cleanAvatar,
      });
      return {
        ...state,
        userClub: cleanClub,
        manager: {
          ...state.manager,
          name: cleanManagerName,
          avatar: cleanAvatar,
        },
      };
    }

    case 'UPDATE_MANAGER_PROFILE': {
      const nextName =
        action.payload.name !== undefined
          ? action.payload.name
          : state.manager.name;
      const nextAvatar = action.payload.avatar
        ? normalizeManagerAvatar({ ...state.manager.avatar, ...action.payload.avatar })
        : state.manager.avatar;
      saveActiveUserProfile({
        clubProfile: state.userClub,
        managerName: nextName,
        managerAvatar: nextAvatar,
      });
      return {
        ...state,
        manager: {
          ...state.manager,
          name: nextName,
          avatar: nextAvatar,
        },
      };
    }

    case 'SELECT_MANAGER_TRAIT': {
      return {
        ...state,
        manager: {
          ...state.manager,
          traitId: action.payload.traitId,
          hasSpun: true,
        },
      };
    }

    case 'SPIN_MANAGER_TRAIT': {
      const pool = MANAGER_TRAIT_LIST.filter(
        (t) => t.id !== state.manager.traitId,
      );
      const chosen = pool[Math.floor(Math.random() * pool.length)];

      return {
        ...state,
        manager: {
          ...state.manager,
          traitId: chosen.id,
          hasSpun: true,
        },
      };
    }

    case 'CONFIRM_MANAGER_TRAIT': {
      if (!state.manager.traitId) return state;
      const trimmedManagerName = state.manager.name.trim() || DEFAULT_MANAGER_NAME;
      const normalizedAvatar = normalizeManagerAvatar(state.manager.avatar);
      const cleanClub = normalizeClubProfile(state.userClub);
      saveActiveUserProfile({
        clubProfile: cleanClub,
        managerName: trimmedManagerName,
        managerAvatar: normalizedAvatar,
      });
      saveClubPreset(cleanClub, {
        name: trimmedManagerName,
        avatar: normalizedAvatar,
      });
      return {
        ...state,
        userClub: cleanClub,
        manager: {
          ...state.manager,
          name: trimmedManagerName,
          avatar: normalizedAvatar,
        },
        phase: 'draft',
        starters: createEmptyStarters(),
        bench: createEmptyBench(),
        season: null,
        phase2Handoff: null,
        draft: {
          currentSlotType: 'starter',
          currentSlotIndex: 0,
          hasSpun: false,
          reels: [],
          completed: false,
        },
      };
    }

    case 'UPDATE_CLUB_PROFILE': {
      const nextClub: UserClubProfile = normalizeClubProfile({
        ...state.userClub,
        ...action.payload,
      });
      saveActiveUserProfile({
        clubProfile: nextClub,
        managerName: state.manager.name,
        managerAvatar: state.manager.avatar,
      });
      return {
        ...state,
        userClub: nextClub,
      };
    }

    case 'SET_DRAFT_LEAGUE_POOL': {
      return {
        ...state,
        draftLeaguePool: [...action.payload.leagues],
      };
    }

    case 'CHANGE_FORMATION': {
      const nextFormation = action.payload.formation;
      if (nextFormation === state.formation) return state;
      // Anti-exploit: never allow formation switch to reset an already-spun draft roulette
      if (state.phase === 'draft' && !state.draft.completed && state.draft.hasSpun) {
        return state;
      }

      const remappedStarters = remapStartersForFormation(
        state.starters,
        state.formation,
        nextFormation,
        state.manager.traitId,
        { individualRoles: state.playerTactics?.individualRoles ?? null },
      );

      // Re-sync draft active slot if switching formation mid-draft (only before spinning)
      let nextDraft = state.draft;
      if (state.phase === 'draft' && !state.draft.completed && !state.draft.hasSpun) {
        const nextEmpty = findNextEmptyDraftSlot(remappedStarters, state.bench);
        if (nextEmpty) {
          nextDraft = {
            ...state.draft,
            currentSlotType: nextEmpty.currentSlotType,
            currentSlotIndex: nextEmpty.currentSlotIndex,
          };
        }
      }

      return {
        ...state,
        formation: nextFormation,
        starters: remappedStarters,
        draft: nextDraft,
        season: state.season
          ? {
              ...state.season,
              clubs: state.season.clubs.map((c) =>
                c.id === USER_CLUB_ID ? { ...c, formation: nextFormation } : c,
              ),
            }
          : null,
      };
    }

    case 'AUTO_OPTIMIZE_LINEUP': {
      // Anti-exploit: never allow quick lineup optimize to reset an already-spun draft roulette
      if (state.phase === 'draft' && !state.draft.completed && state.draft.hasSpun) {
        return state;
      }
      const currentTactic =
        state.season?.nextMatchTactic ??
        state.season?.defaultTactic ??
        state.defaultTactic;
      const { starters: optStarters, bench: optBench } = optimizeBestLineup(
        state.starters,
        state.bench,
        state.formation,
        currentTactic,
        state.manager.traitId,
        state.userClub.name,
        buildUserLineupConstraints(state),
      );

      let nextDraft = state.draft;
      if (state.phase === 'draft' && !state.draft.completed && !state.draft.hasSpun) {
        const nextEmpty = findNextEmptyDraftSlot(optStarters, optBench);
        if (nextEmpty) {
          nextDraft = {
            ...state.draft,
            currentSlotType: nextEmpty.currentSlotType,
            currentSlotIndex: nextEmpty.currentSlotIndex,
          };
        }
      }

      return {
        ...state,
        starters: optStarters,
        bench: optBench,
        draft: nextDraft,
      };
    }

    case 'OPTIMIZE_HALFTIME_STARTERS': {
      const currentTactic =
        action.payload?.tactic ??
        state.season?.nextMatchTactic ??
        state.season?.defaultTactic ??
        state.defaultTactic;
      const optStarters = optimizeCurrentStartersForFormation(
        state.starters,
        state.formation,
        currentTactic,
        state.manager.traitId,
        state.userClub.name,
        { individualRoles: state.playerTactics?.individualRoles ?? null },
      );
      return {
        ...state,
        starters: optStarters,
      };
    }

    case 'SET_DEFAULT_TACTIC': {
      const nextTactic = action.payload.tactic;
      return {
        ...state,
        defaultTactic: nextTactic,
        // v12.60.0 a new tactic snaps every style axis back to that tactic's own default
        teamStyle: nextTactic === state.defaultTactic ? state.teamStyle : {},
        season: state.season
          ? {
              ...state.season,
              defaultTactic: nextTactic,
              nextMatchTactic: null,
              clubs: state.season.clubs.map((c) =>
                c.id === USER_CLUB_ID
                  ? { ...c, defaultTactic: nextTactic }
                  : c,
              ),
            }
          : null,
      };
    }

    case 'SET_TEAM_STYLE_AXIS': {
      // the level is read on the tactic the screen shows (a match-day override, else the default)
      const next = setTeamStyleAxisLevel(
        action.payload.tactic ?? state.defaultTactic,
        state.teamStyle,
        action.payload.axis,
        action.payload.level,
      );
      return { ...state, teamStyle: next };
    }

    case 'RESET_TEAM_STYLE': {
      return { ...state, teamStyle: {} };
    }

    case 'START_DRAFT': {
      return {
        ...state,
        phase: 'draft',
        starters: createEmptyStarters(),
        bench: createEmptyBench(),
        season: null,
        phase2Handoff: null,
        draft: {
          currentSlotType: 'starter',
          currentSlotIndex: 0,
          hasSpun: false,
          reels: [],
          completed: false,
        },
      };
    }

    case 'SPIN_DRAFT_ROULETTE': {
      if (state.phase !== 'draft' || state.draft.hasSpun) return state;
      const isStarter = state.draft.currentSlotType === 'starter';
      const slot = isStarter
        ? FORMATIONS[state.formation].slots[state.draft.currentSlotIndex]
        : BENCH_SLOTS[state.draft.currentSlotIndex];

      const excludeIds = getAllSquadIds(state.starters, state.bench);
      const reels = spinClubRoulette(
        slot.subPosition,
        slot.position,
        excludeIds,
        {
          legendRate: DEFAULT_ROULETTE_LEGEND_RATE,
          allowedLeagueIds: state.draftLeaguePool,
        },
      );

      return {
        ...state,
        draft: {
          ...state.draft,
          hasSpun: true,
          reels,
        },
      };
    }

    case 'PICK_DRAFT_PLAYER': {
      if (
        state.phase !== 'draft' ||
        state.draft.completed ||
        !state.draft.hasSpun ||
        state.draft.reels.length === 0
      ) {
        return state;
      }
      const requested = action.payload.player;
      const canonicalCandidate = state.draft.reels
        .flatMap((r) => r.candidates)
        .find((c) => c.id === requested.id);
      if (!canonicalCandidate) return state;

      const ownedIds = getAllSquadIds(state.starters, state.bench);
      if (ownedIds.has(canonicalCandidate.id)) return state;

      const nextStarters = [...state.starters];
      const nextBench = [...state.bench];

      if (state.draft.currentSlotType === 'starter') {
        nextStarters[state.draft.currentSlotIndex] = canonicalCandidate;
      } else {
        nextBench[state.draft.currentSlotIndex] = canonicalCandidate;
      }

      const nextEmpty = findNextEmptyDraftSlot(nextStarters, nextBench);
      if (nextEmpty) {
        return {
          ...state,
          starters: nextStarters,
          bench: nextBench,
          draft: {
            currentSlotType: nextEmpty.currentSlotType,
            currentSlotIndex: nextEmpty.currentSlotIndex,
            hasSpun: false,
            reels: [],
            completed: false,
          },
        };
      }

      return {
        ...state,
        phase: 'league_select',
        starters: nextStarters,
        bench: nextBench,
        draft: {
          currentSlotType: 'bench',
          currentSlotIndex: 4,
          hasSpun: false,
          reels: [],
          completed: true,
        },
      };
    }

    case 'AUTO_COMPLETE_DRAFT': {
      if (state.phase !== 'draft') return state;
      const nextStarters = [...state.starters];
      const nextBench = [...state.bench];
      const excludeIds = getAllSquadIds(nextStarters, nextBench);
      const formationSlots = FORMATIONS[state.formation].slots;

      // v12.61: auto-complete stays inside the draft budget. Each pick gets an even share of what is
      // left (with headroom for one standout), and never eats the floor cost of the slots after it.
      // v12.66: a reel of three clubs rarely holds anyone under OVR 73, so the reserve per open slot is
      // what one of those costs; when nothing in a reel fits, the slot spins again before overspending
      const AUTO_DRAFT_FLOOR_COST_M = computePlayerDraftCostM({ ovr: 73, isLegend: false });
      const AUTO_DRAFT_RESPINS = 6;
      let spentM = [...nextStarters, ...nextBench].reduce(
        (sum, p) => sum + (p ? computePlayerDraftCostM(p) : 0),
        0,
      );
      let slotsLeft =
        nextStarters.slice(0, 11).filter((p) => !p).length +
        Array.from({ length: 5 }, (_, i) => nextBench[i] ?? null).filter((p) => !p).length;
      const pickWithinBudget = (
        candidates: Player[],
        score: (p: Player) => number,
        respin?: () => Player[],
      ): Player | undefined => {
        const remaining = getTierDraftCapM(state.clubTier) - spentM;
        const hardLimit = remaining - Math.max(0, slotsLeft - 1) * AUTO_DRAFT_FLOOR_COST_M;
        const softLimit = Math.min(hardLimit, (remaining / Math.max(1, slotsLeft)) * 1.8);
        const seen: Player[] = [];
        let pool = candidates;
        for (let attempt = 0; attempt <= AUTO_DRAFT_RESPINS; attempt += 1) {
          seen.push(...pool);
          const ranked = [...pool].sort((x, y) => score(y) - score(x));
          const pick =
            ranked.find((p) => computePlayerDraftCostM(p) <= softLimit) ??
            ranked.find((p) => computePlayerDraftCostM(p) <= hardLimit);
          if (pick) return pick;
          if (!respin) break;
          pool = respin();
        }
        if (seen.length === 0) return undefined;
        return [...seen].sort((x, y) => computePlayerDraftCostM(x) - computePlayerDraftCostM(y))[0];
      };
      const commitPick = (p: Player) => {
        spentM += computePlayerDraftCostM(p);
        slotsLeft = Math.max(0, slotsLeft - 1);
        excludeIds.add(p.id);
      };

      for (let i = 0; i < 11; i += 1) {
        if (nextStarters[i]) continue;
        const slot = formationSlots[i];
        const reels =
          state.draft.currentSlotType === 'starter' &&
          state.draft.currentSlotIndex === i &&
          state.draft.hasSpun &&
          state.draft.reels.length > 0
            ? state.draft.reels
            : spinClubRoulette(slot.subPosition, slot.position, excludeIds, {
                legendRate: DEFAULT_ROULETTE_LEGEND_RATE,
                allowedLeagueIds: state.draftLeaguePool,
              });
        const allCandidates = reels.flatMap((r) => r.candidates);
        const best = pickWithinBudget(
          allCandidates,
          (p) => evaluatePositionFit(p, slot.subPosition, state.manager.traitId).effectiveOvr,
          () =>
            spinClubRoulette(slot.subPosition, slot.position, excludeIds, {
              legendRate: DEFAULT_ROULETTE_LEGEND_RATE,
              allowedLeagueIds: state.draftLeaguePool,
            }).flatMap((r) => r.candidates),
        );
        if (best) {
          nextStarters[i] = best;
          commitPick(best);
        }
      }

      for (let i = 0; i < 5; i += 1) {
        if (nextBench[i]) continue;
        const slot = BENCH_SLOTS[i];
        const reels =
          state.draft.currentSlotType === 'bench' &&
          state.draft.currentSlotIndex === i &&
          state.draft.hasSpun &&
          state.draft.reels.length > 0
            ? state.draft.reels
            : spinClubRoulette(slot.subPosition, slot.position, excludeIds, {
                legendRate: DEFAULT_ROULETTE_LEGEND_RATE,
                allowedLeagueIds: state.draftLeaguePool,
              });
        const allCandidates = reels.flatMap((r) => r.candidates);
        const best = pickWithinBudget(allCandidates, (p) => p.ovr, () =>
          spinClubRoulette(slot.subPosition, slot.position, excludeIds, {
            legendRate: DEFAULT_ROULETTE_LEGEND_RATE,
            allowedLeagueIds: state.draftLeaguePool,
          }).flatMap((r) => r.candidates),
        );
        if (best) {
          nextBench[i] = best;
          commitPick(best);
        }
      }

      // v12.61: one final best-XI pass, so the strongest players never open the season on the bench
      const draftTactic = state.season?.defaultTactic ?? state.defaultTactic;
      const optimized = optimizeBestLineup(
        nextStarters,
        nextBench,
        state.formation,
        draftTactic,
        state.manager.traitId,
        state.userClub.name,
        { individualRoles: state.playerTactics?.individualRoles ?? null },
      );
      const finalStarters = optimized.starters.every((p) => p !== null)
        ? optimized.starters
        : nextStarters;
      const finalBench = optimized.starters.every((p) => p !== null)
        ? Array.from({ length: Math.max(5, nextBench.length) }, (_, i) => optimized.bench[i] ?? null)
        : nextBench;

      return {
        ...state,
        phase: 'league_select',
        starters: finalStarters,
        bench: finalBench,
        draft: {
          currentSlotType: 'bench',
          currentSlotIndex: 4,
          hasSpun: false,
          reels: [],
          completed: true,
        },
      };
    }

    case 'SWAP_SQUAD_POSITIONS': {
      const { from, to } = action.payload;
      if (from.area === to.area && from.index === to.index) return state;

      // Anti-exploit: once roulette is spun in draft, block swapping into the active empty slot
      // so users cannot force-reset draft.hasSpun / draft.reels for infinite re-rolls!
      if (state.phase === 'draft' && !state.draft.completed && state.draft.hasSpun) {
        const isActiveSlot = (loc: { area: 'starter' | 'bench'; index: number }) =>
          loc.area === state.draft.currentSlotType &&
          loc.index === state.draft.currentSlotIndex;
        if (isActiveSlot(from) || isActiveSlot(to)) {
          return state;
        }
      }

      const nextStarters = [...state.starters];
      const nextBench = [...state.bench];

      const getP = (loc: { area: 'starter' | 'bench'; index: number }) =>
        loc.area === 'starter' ? nextStarters[loc.index] : nextBench[loc.index];
      const setP = (
        loc: { area: 'starter' | 'bench'; index: number },
        p: Player | null,
      ) => {
        if (loc.area === 'starter') nextStarters[loc.index] = p;
        else nextBench[loc.index] = p;
      };

      const pFrom = getP(from);
      const pTo = getP(to);

      // During draft, allow swapping a placed player with either another player OR an empty slot
      if (state.phase === 'draft') {
        if (!pFrom && !pTo) return state;
      } else {
        if (!pFrom || !pTo) return state;
      }

      setP(from, pTo);
      setP(to, pFrom);

      // Re-sync next empty draft slot ONLY before roulette has been spun (never clear spun reels)
      let nextDraft = state.draft;
      if (state.phase === 'draft' && !state.draft.completed && !state.draft.hasSpun) {
        const nextEmpty = findNextEmptyDraftSlot(nextStarters, nextBench);
        if (nextEmpty) {
          nextDraft = {
            ...state.draft,
            currentSlotType: nextEmpty.currentSlotType,
            currentSlotIndex: nextEmpty.currentSlotIndex,
          };
        }
      }

      // Track locker-room sub count & sub record if a starter <-> bench swap occurred during halftime or extra time breaks
      const isBenchSub = from.area !== to.area;
      let nextSeason = state.season;
      const livePhase = state.season?.liveHalftime?.phase;
      if (
        state.season &&
        state.season.liveHalftime &&
        (livePhase === 'halftime' ||
          livePhase === 'extra_time_break' ||
          livePhase === 'extra_time_ht') &&
        isBenchSub
      ) {
        const maxSubs =
          livePhase === 'halftime' ? MAX_MATCH_SUBS : MAX_MATCH_SUBS + 1;
        if (state.season.liveHalftime.halftimeSubsMade >= maxSubs) {
          return state;
        }
        const starterIdx = from.area === 'starter' ? from.index : to.index;
        const benchIdx = from.area === 'bench' ? from.index : to.index;
        const outP = state.starters[starterIdx];
        const inP = state.bench[benchIdx];
        if (inP && isPlayerUnavailable(state.season.playerConditions?.[inP.id])) return state;
        const prevSubs = state.season.liveHalftime.liveSubs ?? [];
        const subMinute =
          livePhase === 'halftime'
            ? 45
            : livePhase === 'extra_time_break'
              ? 90
              : 105;
        const addedSub: LiveSubRecord[] =
          outP && inP
            ? [
                {
                  minute: subMinute,
                  outPlayerId: outP.id,
                  outPlayerName: outP.name,
                  inPlayerId: inP.id,
                  inPlayerName: inP.name,
                  slotIndex: starterIdx,
                },
              ]
            : [];
        nextSeason = {
          ...state.season,
          liveHalftime: {
            ...state.season.liveHalftime,
            halftimeSubsMade: state.season.liveHalftime.halftimeSubsMade + 1,
            liveSubs: [...prevSubs, ...addedSub],
          },
        };
      }

      return {
        ...state,
        starters: nextStarters,
        bench: nextBench,
        draft: nextDraft,
        season: nextSeason,
      };
    }

    case 'SELECT_LEAGUE': {
      const league = getLeagueById(action.payload.leagueId);
      const weakest = getWeakestClub(league);
      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);

      const budgetState = createTierOpeningBudgetState(
        [...filledStarters, ...filledBench],
        state.storyMode ? undefined : state.clubTier,
      );

      const chem = calculateChemistry(
        state.formation,
        filledStarters,
        state.defaultTactic,
        state.manager.traitId,
        undefined,
        { userClubName: state.userClub.name, ffpChemPenalty: budgetState.chemPenalty },
      );
      const ratings = calculateTeamRatings(
        state.formation,
        filledStarters,
        chem.total,
        state.manager.traitId,
        chem.slotSynergies,
        state.defaultTactic,
      );
      const userClubEntry = buildUserClubEntry(
        state.userClub,
        state.formation,
        state.defaultTactic,
        filledStarters,
        ratings,
      );

      const dataSheetClubs = league.clubs.map((c) =>
        c.id === weakest.id ? userClubEntry : c,
      );

      const allocatedIds = new Set<string>([
        ...filledStarters.map((p) => p.id),
        ...filledBench.map((p) => p.id),
      ]);

      const aiRosters: Record<string, Player[]> = {};
      for (const c of dataSheetClubs) {
        if (c.id !== USER_CLUB_ID) {
          const sq16 = buildAiClubSquad16({
            club: c,
            leagueId: league.id,
            excludeIds: allocatedIds,
          });
          const full16 = [...sq16.starters, ...sq16.bench];
          for (const p of full16) allocatedIds.add(p.id);
          aiRosters[c.id] = full16;
        }
      }
      // v12.80 season one rates clubs from their rosters, the same formula as every offseason
      const clubs = rateOpeningClubsFromRosters(dataSheetClubs, aiRosters, USER_CLUB_ID);

      const fixtures = generateDoubleRoundRobin(clubs);
      const standings = createInitialStandings(clubs);
      const allPlayerStats = createInitialPlayerStatsMap({
        clubs,
        userClub: userClubEntry,
        userSquad: [...filledStarters, ...filledBench],
        aiRosters,
      });
      const cup = createDomesticCupState(league.id, clubs, league.totalRounds);
      const cupPlayerStats = createInitialPlayerStatsMap({
        clubs,
        userClub: userClubEntry,
        userSquad: [...filledStarters, ...filledBench],
        aiRosters,
      });

      const openingBlockedNames = collectGlobalBlockedYouthNames({
        usedYouthNames: state.usedYouthNames,
        starters: filledStarters,
        bench: filledBench,
        aiRosters,
      });
      const openingAcademyYouth = generateOpeningAcademyYouth({
        leagueId: league.id,
        userClubName: state.userClub.name,
        seasonNumber: 1,
        managerTraitId: state.manager.traitId,
        userSquad: [...filledStarters, ...filledBench],
        excludeIds: allocatedIds,
        existingNames: openingBlockedNames,
        usedYouthNames: state.usedYouthNames,
      });
      for (const y of openingAcademyYouth) allocatedIds.add(y.id);
      const openingUsedYouthNames = mergeUsedYouthNames(
        state.usedYouthNames,
        openingAcademyYouth.map((y) => y.name),
      );

      const season: SeasonState = {
        runId: generateSeasonRunId(),
        leagueId: league.id,
        replacedClubName: weakest.name,
        defaultTactic: state.defaultTactic,
        nextMatchTactic: null,
        clubs,
        aiRosters,
        fixtures,
        currentRound: 0,
        totalRounds: league.totalRounds,
        transferWindows: getSingleWinterTransferWindows(league.totalRounds),
        standings,
        otherLeagues: rateOpeningOtherLeagues(createOtherLeaguesState(league.id, allocatedIds, Math.random, 16)),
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
        departedPlayerIds: [],
        freeAgentPool: [],
        releasedToFaIds: [],
        userReleasedFaIds: [],
        loanedIn: [],
        academyYouth: openingAcademyYouth,
        academyGrowthEvents: [],
        academyMidseasonCheckDone: false,
        usedYouthNames: openingUsedYouthNames,
        faSigningsUsed: 0,
        draftBudgetCarryover: budgetState.draftBudgetCarryover ?? 0,
        playerConditions: {},
        managerEvents: createDefaultManagerEventsState(),
        pendingInjuryAlerts: [],
        budgetState,
        pendingFfpOpeningNotice: budgetState.ffpTier >= 1,
        tacticalAdaptation: createInitialTacticalAdaptationState(),
        staffCoach: createInitialStaffCoachState(),
        awakenedPlayers: {},
        pendingAwakeningAlerts: [],
        seasonNumber: 1,
        defendingChampionLeague: false,
        newsFeed: createInitialNewsFeedState(),
        pendingCommercialRevenueM: 0,
        commercialTicketDeltaM: 0,
        commercialDecisionLogs: [],
        commercialEventsTriggeredCount: 0,
        matchesSinceLastCommercialEvent: 0,
        pendingCommercialNews: [],
        seasonOriginalSquadIds: [...state.starters, ...state.bench]
          .filter((p): p is Player => p !== null)
          .map((p) => p.id),
        seasonTurnoverCount: 0,
        departedCorePlayers: [],
        pendingKickoffBriefing: true,
        pendingMidSeasonReview: false,
        midSeasonReviewShown: false,
        upcomingTransferHints: null,
        recentMarketNewsCues: [],
        acquiredInCurrentWindowIds: [],
        faDramaShockHints: [],
        youthMatchGrowthEvents: [],
        clubBusiness: createSeasonBusinessState(state, 1),
      };

      const openingOdds = appendSeasonOddsSnapshots({
        season,
        userStarters: state.starters,
        userBench: state.bench,
      });
      season.titleOddsHistory = openingOdds.titleOddsHistory;
      season.mvpOddsHistory = openingOdds.mvpOddsHistory;

      const startedState: GameState = {
        ...state,
        phase: 'season',
        usedYouthNames: openingUsedYouthNames,
        season,
        phase2Handoff: null,
        dynasty: {
          ...createInitialDynastyState(state.draftLeaguePool, [
            ...state.starters,
            ...state.bench,
          ]),
          academyYouth: openingAcademyYouth,
          academyGrowthEvents: [],
          usedYouthNames: openingUsedYouthNames,
        },
      };

      const syncedWithFa = syncOrRotateAlwaysFaMarket(startedState);
      if (syncedWithFa.season) {
        const dramaHints = ensureFaDramaShockSchedule(syncedWithFa);
        return {
          ...syncedWithFa,
          season: {
            ...syncedWithFa.season,
            faDramaShockHints: dramaHints,
          },
        };
      }
      return syncedWithFa;
    }

    case 'SET_NEXT_MATCH_TACTIC': {
      if (!state.season) return state;
      return {
        ...state,
        season: {
          ...state.season,
          nextMatchTactic: action.payload.tactic,
        },
      };
    }

    case 'SET_SKIP_AUTO_VARIATION': {
      if (!state.season) return state;
      return {
        ...state,
        season: {
          ...state.season,
          skipAutoVariation: action.payload.enabled,
        },
      };
    }

    case 'SET_NEXT_MATCH_GAMBIT': {
      if (!state.season) return state;
      return {
        ...state,
        season: {
          ...state.season,
          nextMatchGambit: null,
        },
      };
    }

    case 'START_LIVE_MATCH': {
      if ((state.phase !== 'season' && state.phase !== 'ucl') || !state.season) {
        return state;
      }
      if (state.season.transferMarket.isOpen || state.season.liveHalftime) {
        return state;
      }

      const activeTactic =
        state.season.nextMatchTactic ?? state.season.defaultTactic;
      const condMap = state.season.playerConditions;
      const side = resolveMatchdaySide({
        starters: state.starters,
        bench: state.bench,
        conditionMap: condMap,
        formation: state.formation,
        managerTraitId: state.manager.traitId,
        playerTactics: state.playerTactics,
      });
      const { starters: filledStarters, bench: filledBench } = side;
      const teamMorale = state.season.managerEvents?.teamMorale ?? 0;
      const effectiveUserStarters = applyUserMatchEffects(
        filledStarters,
        condMap,
        teamMorale,
        state.season.monthlyAwards,
      );
      const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
        userClubName: state.userClub.name,
        formation: state.formation,
        starters: effectiveUserStarters,
        tactic: activeTactic,
        managerTraitId: state.manager.traitId,
        season: state.season,
      });

      let userFixture: SeasonState['fixtures'][number] | null = null;
      let competition: 'league' | 'cup' | 'ucl' = 'league';
      let competitionLabel = '';
      let isKnockoutDecider = false;
      let aggHomeBeforeMatch: number | undefined;
      let aggAwayBeforeMatch: number | undefined;
      let awayGoalsRule: boolean | undefined;
      let activeClubs: Club[] = state.season.clubs;
      let activeAiRosters: Record<string, Player[]> = state.season.aiRosters;
      let activeStandings = state.season.standings;

      if (state.phase === 'ucl' && state.season.ucl) {
        const ucl = state.season.ucl;
        if (ucl.stage === 'special_transfer' || ucl.stage === 'completed') {
          return state;
        }
        competition = 'ucl';
        activeClubs = ucl.clubs;
        activeAiRosters = ucl.aiRosters;
        activeStandings = ucl.standings;

        if (ucl.stage === 'league_phase') {
          userFixture = findNextUserUclLeaguePhaseFixture(ucl, USER_CLUB_ID);
          competitionLabel = `UCL 리그 페이즈 ${ucl.leaguePhaseRound + 1}R`;
          isKnockoutDecider = false;
        } else {
          const ko = getUserKnockoutFixtureInfo(ucl, USER_CLUB_ID);
          if (!ko) return state;
          userFixture = ko.fixture;
          competitionLabel = ko.competitionLabel;
          isKnockoutDecider = ko.isDecider;
          aggHomeBeforeMatch = ko.aggHomeBeforeMatch;
          aggAwayBeforeMatch = ko.aggAwayBeforeMatch;
          awayGoalsRule = ko.awayGoalsRule;
        }
      } else if (state.season.cup?.pendingStage) {
        const stage = state.season.cup.pendingStage;
        const userNode = findUserCupMatch(state.season.cup, stage, USER_CLUB_ID);
        if (!userNode) return state;
        competition = 'cup';
        competitionLabel = `${state.season.cup.meta.koreanName} ${CUP_STAGE_LABELS[stage]}`;
        isKnockoutDecider = true;
        userFixture = cupNodeToFixture(
          userNode,
          CUP_STAGE_ORDER.indexOf(stage) + 1,
        );
      } else {
        const nextRound = state.season.currentRound + 1;
        if (nextRound > state.season.totalRounds) return state;
        userFixture =
          state.season.fixtures.find(
            (f) =>
              f.round === nextRound &&
              (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
          ) ?? null;
        const league = getLeagueById(state.season.leagueId);
        competitionLabel = `${league.koreanName} ${nextRound}R`;
      }

      if (!userFixture) return state;

      const clubsById: Record<string, Club> = {};
      for (const c of activeClubs) {
        clubsById[c.id] =
          c.id === USER_CLUB_ID
            ? {
                ...c,
                formation: state.formation,
                att: ratings.att,
                mid: ratings.mid,
                def: ratings.def,
              }
            : c;
      }

      const homeClub = clubsById[userFixture.homeTeamId];
      const awayClub = clubsById[userFixture.awayTeamId];
      if (!homeClub || !awayClub) return state;

      const { ownedIds: liveOwnedIds, excludeIds: liveExcludeIds } =
        buildUserExclusionSets(
          filledStarters,
          filledBench,
          state.season.departedPlayerIds,
        );
      const homeRoster =
        userFixture.homeTeamId === USER_CLUB_ID
          ? effectiveUserStarters
          : prepareAiClubLineupForMatch({
              club: homeClub,
              baseRoster: activeAiRosters[userFixture.homeTeamId] ?? [],
              conditionMap: condMap,
              excludeIds: liveExcludeIds,
              ownedIds: liveOwnedIds,
            }).effectiveStarters;
      const awayRoster =
        userFixture.awayTeamId === USER_CLUB_ID
          ? effectiveUserStarters
          : prepareAiClubLineupForMatch({
              club: awayClub,
              baseRoster: activeAiRosters[userFixture.awayTeamId] ?? [],
              conditionMap: condMap,
              excludeIds: liveExcludeIds,
              ownedIds: liveOwnedIds,
            }).effectiveStarters;

      const oppId =
        userFixture.homeTeamId === USER_CLUB_ID
          ? userFixture.awayTeamId
          : userFixture.homeTeamId;
      const oppIdx = activeStandings.findIndex((r) => r.teamId === oppId);
      const oppClubLive =
        userFixture.homeTeamId === USER_CLUB_ID ? awayClub : homeClub;
      const oppRosterLive =
        userFixture.homeTeamId === USER_CLUB_ID ? awayRoster : homeRoster;
      const liveSpotlightInfo = evaluateBigMatchSpotlight({
        season: state.season,
        dynasty: state.dynasty,
        userSquad: [...filledStarters, ...filledBench],
        opponentClub: oppClubLive,
        opponentRoster: oppRosterLive,
        competition,
        round: userFixture.round,
        cupStage: competition === 'cup' ? (state.season.cup?.pendingStage ?? null) : null,
        uclStage: competition === 'ucl' ? (state.season.ucl?.stage ?? null) : null,
        uclLeg:
          competition === 'ucl'
            ? state.season.ucl?.stage === 'final'
              ? null
              : (state.season.ucl?.knockoutLeg ?? null)
            : null,
        isStoryMode: Boolean(state.storyMode),
      });

      // v12.62 the match's own seed, saved with its half-time state (no stage of it can be re-rolled)
      const liveResultSeed = createLiveMatchSeed();
      const halftime = simulateFirstHalf({
        rng: createMatchRng(`${liveResultSeed}|h1`),
        fixture: userFixture,
        homeClub,
        awayClub,
        homeRoster,
        awayRoster,
        userContext: {
          userClubId: USER_CLUB_ID,
          starters: effectiveUserStarters,
          formation: state.formation,
          tactic: activeTactic,
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: state.manager.traitId,
          staffCoachId,
          tacticalHistory: state.season.tacticalAdaptation?.history,
          competition,
          opponentRank: oppIdx === -1 ? undefined : oppIdx + 1,
          isBigKnockout:
            (competition === 'cup' && /(준결승|결승)/.test(competitionLabel)) ||
            (competition === 'ucl' && /(16강|8강|4강|준결승|결승|플레이오프)/.test(competitionLabel)),
          playerTactics: side.playerTactics,
          teamStyle: state.teamStyle,
          roleFamiliarity: state.season.roleFamiliarity,
          focusedDevelopmentPlayerIds: state.season.focusedDevelopmentPlayerIds,
          preMatchGambit: null,
          spotlightInfo: liveSpotlightInfo,
        },
      });

      const season = noteInjuryCovers(state.season, side.covers, state.formation);
      return {
        ...state,
        // (the saved eleven comes back at full time: `preMatchStarters`)
        starters: side.starterSlots,
        bench: side.benchSlots,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            resultSeed: liveResultSeed,
            competition,
            competitionLabel,
            isKnockoutDecider,
            aggHomeBeforeMatch,
            aggAwayBeforeMatch,
            ...(awayGoalsRule ? { awayGoalsRule: true } : {}),
            preMatchStarters: [...state.starters],
            preMatchBench: [...state.bench],
            ...(side.covers.length > 0
              ? { kickoffStarters: [...side.starterSlots], kickoffBench: [...side.benchSlots] }
              : {}),
            preMatchFormation: state.formation,
            touchlineTimeline: [
              {
                fromMinute: 0,
                tempo: 'balanced',
                markerPlayerId: null,
                tactic: activeTactic,
              },
            ],
          },
        },
      };
    }

    case 'ENTER_HALFTIME_LOCKER': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      if (!season || !halftime) return state;
      const staffCoachId = season.staffCoach?.hiredCoachId ?? null;
      const frozen45 =
        halftime.staminaSnapshotMinute === 45 && halftime.staminaSnapshotByPlayerId
          ? halftime.staminaSnapshotByPlayerId
          : captureLineupStaminaSnapshot({
              starters: state.starters,
              formation: state.formation,
              tactic: halftime.userTacticAtKickoff,
              teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(halftime.userTacticAtKickoff, state.teamStyle),
              minute: 45,
              managerTraitId: state.manager.traitId,
              staffCoachId,
              tempoMode: halftime.touchlineDirectives?.tempo ?? 'balanced',
              manMarkMarkerId:
                halftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
              touchlineTimeline: halftime.touchlineTimeline,
            });
      return {
        ...state,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            phase: 'halftime',
            staminaSnapshotByPlayerId: frozen45,
            staminaSnapshotMinute: 45,
          },
        },
      };
    }

    case 'APPLY_LIVE_HALF_OUTCOME': {
      // v12.55 the 2D match decided this half on the pitch: its goals / saves / chances become the record
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      if (!season || !halftime) return state;
      const { outcome } = action.payload;
      // v12.87 the extra-time halves too; the second one is settled from the pitch's 120' score
      const next = applyLiveHalfToHalftime(halftime, outcome, (merged) =>
        settleSoloLiveExtraTime(state, halftime, merged),
      );
      if (next === halftime) return state;
      return {
        ...state,
        season: { ...season, liveHalftime: next },
      };
    }

    case 'START_SECOND_HALF_BROADCAST': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      if (
        (state.phase !== 'season' && state.phase !== 'ucl') ||
        !season ||
        !halftime
      ) {
        return state;
      }

      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const { secondHalfTactic, subPlayerIds, firstHalfStarters } = action.payload;

      const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
        userClubName: state.userClub.name,
        formation: state.formation,
        starters: filledStarters,
        tactic: secondHalfTactic,
        managerTraitId: state.manager.traitId,
        season,
      });

      const activeClubs =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.clubs
          : season.clubs;
      const activeAiRosters =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.aiRosters
          : season.aiRosters;
      const activeStandings =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.standings
          : season.standings;

      const clubsById: Record<string, Club> = {};
      for (const c of activeClubs) {
        clubsById[c.id] =
          c.id === USER_CLUB_ID
            ? {
                ...c,
                formation: state.formation,
                att: ratings.att,
                mid: ratings.mid,
                def: ratings.def,
              }
            : c;
      }

      const oppId = halftime.isUserHome
        ? halftime.awayTeamId
        : halftime.homeTeamId;
      const oppIdx = activeStandings.findIndex((r) => r.teamId === oppId);
      const { ownedIds: shOwnedIds, excludeIds: shExcludeIds } =
        buildUserExclusionSets(
          filledStarters,
          filledBench,
          season.departedPlayerIds,
        );
      const oppFullRoster = buildSafeOpponentLiveRoster({
        club: clubsById[oppId],
        baseRoster: activeAiRosters[oppId] ?? [],
        conditionMap: season.playerConditions,
        ownedIds: shOwnedIds,
        excludeIds: shExcludeIds,
        includeBench: true,
      });

      const frozen45 =
        halftime.staminaSnapshotMinute === 45 && halftime.staminaSnapshotByPlayerId
          ? halftime.staminaSnapshotByPlayerId
          : captureLineupStaminaSnapshot({
              starters:
                firstHalfStarters && firstHalfStarters.length > 0
                  ? firstHalfStarters
                  : state.starters,
              formation: halftime.userFormationAtKickoff,
              tactic: halftime.userTacticAtKickoff,
              teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(
                halftime.userTacticAtKickoff,
                state.teamStyle,
              ),
              minute: 45,
              managerTraitId: state.manager.traitId,
              staffCoachId,
              tempoMode: halftime.touchlineDirectives?.tempo ?? 'balanced',
              manMarkMarkerId:
                halftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
              touchlineTimeline: halftime.touchlineTimeline,
            });
      const nextTimeline = appendTacticSegment(
        halftime.touchlineTimeline,
        45,
        secondHalfTactic,
        halftime.userTacticAtKickoff,
        halftime.touchlineDirectives,
      );

      const userMatchResult = simulateSecondHalf({
        rng: liveMatchRng(halftime, 'h2'),
        halftime: {
          ...halftime,
          touchlineTimeline: nextTimeline,
          staminaSnapshotByPlayerId: frozen45,
          staminaSnapshotMinute: 45,
        },
        homeClub: clubsById[halftime.homeTeamId],
        awayClub: clubsById[halftime.awayTeamId],
        homeRoster: halftime.isUserHome ? filledStarters : oppFullRoster,
        awayRoster: halftime.isUserHome ? oppFullRoster : filledStarters,
        userContext: {
          userClubId: USER_CLUB_ID,
          starters: filledStarters,
          bench: filledBench,
          formation: state.formation,
          tactic: secondHalfTactic,
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: state.manager.traitId,
          staffCoachId,
          tacticalHistory: season.tacticalAdaptation?.history,
          competition: halftime.competition,
          opponentRank: oppIdx === -1 ? undefined : oppIdx + 1,
          isBigKnockout:
            (halftime.competition === 'cup' && /(준결승|결승)/.test(halftime.competitionLabel ?? '')) ||
            (halftime.competition === 'ucl' && /(16강|8강|4강|준결승|결승|플레이오프)/.test(halftime.competitionLabel ?? '')),
          halftimeSubIds: subPlayerIds,
          firstHalfStarters,
          liveSubs: halftime.liveSubs ?? [],
          touchlineDirectives: halftime.touchlineDirectives,
          touchlineTimeline: nextTimeline,
          staminaSnapshotByPlayerId: frozen45,
          staminaSnapshotMinute: 45,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
          roleFamiliarity: adaptLiveRoleFamiliarity(season.roleFamiliarity, halftime.interventionLog, resolveManagerCommandProfile({ traitId: state.manager.traitId, staffCoachId: season.staffCoach?.hiredCoachId ?? null })),
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
        },
      });

      return {
        ...state,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            phase: 'second_half',
            homeTactic: userMatchResult.homeTactic,
            awayTactic: userMatchResult.awayTactic,
            homeFormation: userMatchResult.homeFormation,
            awayFormation: userMatchResult.awayFormation,
            aiHalftimeAdjustment: userMatchResult.aiHalftimeAdjustment,
            touchlineTimeline: nextTimeline,
            staminaSnapshotByPlayerId: frozen45,
            staminaSnapshotMinute: 45,
            fullMatchResult: userMatchResult,
          },
        },
      };
    }

    case 'APPLY_SECOND_HALF_LIVE_SUB': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      const currentResult = halftime?.fullMatchResult ?? null;
      // v12.79 extra time takes the same live sub (one more change allowed, the rest of that half re-played)
      const isEtLiveSub = halftime?.phase === 'extra_time' || halftime?.phase === 'extra_time_2';
      if (
        (state.phase !== 'season' && state.phase !== 'ucl') ||
        !season ||
        !halftime ||
        (halftime.phase !== 'second_half' && !isEtLiveSub) ||
        !currentResult
      ) {
        return state;
      }

      const {
        minute,
        subs,
        nextStarters: payloadStarters,
        nextBench: payloadBench,
        firstHalfStarters,
        halftimeSubIds,
      } = action.payload;

      const remainingAllowed = Math.max(
        0,
        (isEtLiveSub ? MAX_MATCH_SUBS + 1 : MAX_MATCH_SUBS) - halftime.halftimeSubsMade,
      );
      const validSubs = subs.slice(0, remainingAllowed);

      let nextStarters = [...state.starters];
      let nextBench = [...state.bench];
      const newSubRecords: LiveSubRecord[] = [];

      const hasExplicitLineup =
        Array.isArray(payloadStarters) &&
        payloadStarters.length === 11 &&
        Array.isArray(payloadBench) &&
        payloadBench.length === 5;

      if (hasExplicitLineup) {
        const playerById = new Map<string, Player>();
        for (const p of [...state.starters, ...state.bench]) {
          if (p) playerById.set(p.id, p);
        }
        nextStarters = [...payloadStarters];
        nextBench = [...payloadBench];

        for (const s of validSubs) {
          const outP = s.outPlayerId
            ? playerById.get(s.outPlayerId)
            : s.starterIndex !== undefined
              ? state.starters[s.starterIndex]
              : null;
          const inP = s.inPlayerId
            ? playerById.get(s.inPlayerId)
            : s.benchIndex !== undefined
              ? state.bench[s.benchIndex]
              : null;
          if (!outP || !inP) continue;
          const finalSlotIdx = nextStarters.findIndex((p) => p?.id === inP.id);
          newSubRecords.push({
            minute,
            outPlayerId: outP.id,
            outPlayerName: outP.name,
            inPlayerId: inP.id,
            inPlayerName: inP.name,
            slotIndex: finalSlotIdx >= 0 ? finalSlotIdx : (s.starterIndex ?? 0),
          });
        }
      } else {
        if (validSubs.length === 0) return state;
        for (const s of validSubs) {
          if (s.starterIndex === undefined || s.benchIndex === undefined) continue;
          const outP = nextStarters[s.starterIndex];
          const inP = nextBench[s.benchIndex];
          if (!outP || !inP) continue;
          nextStarters[s.starterIndex] = inP;
          nextBench[s.benchIndex] = outP;
          newSubRecords.push({
            minute,
            outPlayerId: outP.id,
            outPlayerName: outP.name,
            inPlayerId: inP.id,
            inPlayerName: inP.name,
            slotIndex: s.starterIndex,
          });
        }
      }

      if (newSubRecords.some((r) => isPlayerUnavailable(season.playerConditions?.[r.inPlayerId]))) {
        return state;
      }

      const lineupPositionsChanged = nextStarters.some(
        (p, idx) => p?.id !== state.starters[idx]?.id,
      );
      if (newSubRecords.length === 0 && !lineupPositionsChanged) return state;

      const filledStarters = nextStarters.filter((p): p is Player => p !== null);
      const filledBench = nextBench.filter((p): p is Player => p !== null);
      const userTactic = halftime.isUserHome
        ? currentResult.homeTactic
        : currentResult.awayTactic;

      const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
        userClubName: state.userClub.name,
        formation: state.formation,
        starters: filledStarters,
        tactic: userTactic,
        managerTraitId: state.manager.traitId,
        season,
      });

      const activeClubs =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.clubs
          : season.clubs;
      const activeAiRosters =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.aiRosters
          : season.aiRosters;
      const activeStandings =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.standings
          : season.standings;

      const clubsById: Record<string, Club> = {};
      for (const c of activeClubs) {
        clubsById[c.id] =
          c.id === USER_CLUB_ID
            ? {
                ...c,
                formation: state.formation,
                att: ratings.att,
                mid: ratings.mid,
                def: ratings.def,
              }
            : c;
      }

      const oppId = halftime.isUserHome
        ? halftime.awayTeamId
        : halftime.homeTeamId;
      const oppIdx = activeStandings.findIndex((r) => r.teamId === oppId);
      const allSubsSoFar = [...(halftime.liveSubs ?? []), ...newSubRecords];
      const { ownedIds: subOwnedIds, excludeIds: subExcludeIds } =
        buildUserExclusionSets(
          filledStarters,
          filledBench,
          season.departedPlayerIds,
        );
      const safeOppRoster = buildSafeOpponentLiveRoster({
        club: clubsById[oppId],
        baseRoster: activeAiRosters[oppId] ?? [],
        conditionMap: season.playerConditions,
        ownedIds: subOwnedIds,
        excludeIds: subExcludeIds,
      });

      const liveSubUserContext = {
          userClubId: USER_CLUB_ID,
          starters: filledStarters,
          bench: filledBench,
          formation: state.formation,
          tactic: userTactic,
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: state.manager.traitId,
          staffCoachId,
          tacticalHistory: season.tacticalAdaptation?.history,
          competition: halftime.competition,
          opponentRank: oppIdx === -1 ? undefined : oppIdx + 1,
          isBigKnockout:
            (halftime.competition === 'cup' && /(준결승|결승)/.test(halftime.competitionLabel ?? '')) ||
            (halftime.competition === 'ucl' && /(16강|8강|4강|준결승|결승|플레이오프)/.test(halftime.competitionLabel ?? '')),
          halftimeSubIds,
          firstHalfStarters,
          liveSubs: allSubsSoFar,
          touchlineDirectives: halftime.touchlineDirectives,
          touchlineTimeline: halftime.touchlineTimeline,
          staminaSnapshotByPlayerId: halftime.staminaSnapshotByPlayerId,
          staminaSnapshotMinute: halftime.staminaSnapshotMinute,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
          roleFamiliarity: adaptLiveRoleFamiliarity(season.roleFamiliarity, halftime.interventionLog, resolveManagerCommandProfile({ traitId: state.manager.traitId, staffCoachId: season.staffCoach?.hiredCoachId ?? null })),
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
      };
      const updatedResult = isEtLiveSub
        ? resimulateRemainingExtraTime({
            rng: liveMatchRng(halftime, `ret-sub-${minute}`),
            halftime,
            currentResult,
            fromMinute: minute,
            endMinute: halftime.phase === 'extra_time' ? 105 : 120,
            homeClub: clubsById[halftime.homeTeamId],
            awayClub: clubsById[halftime.awayTeamId],
            homeRoster: halftime.isUserHome ? filledStarters : safeOppRoster,
            awayRoster: halftime.isUserHome ? safeOppRoster : filledStarters,
            userContext: { ...liveSubUserContext, liveFromMinute: minute },
            newSubs: newSubRecords,
          })
        : resimulateRemainingSecondHalf({
            rng: liveMatchRng(halftime, `r2-${minute}`),
            halftime,
            currentResult,
            fromMinute: minute,
            newSubs: newSubRecords,
            allSubsSoFar,
            homeClub: clubsById[halftime.homeTeamId],
            awayClub: clubsById[halftime.awayTeamId],
            homeRoster: halftime.isUserHome ? filledStarters : safeOppRoster,
            awayRoster: halftime.isUserHome ? safeOppRoster : filledStarters,
            userContext: liveSubUserContext,
          });

      return {
        ...state,
        starters: nextStarters,
        bench: nextBench,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            halftimeSubsMade: halftime.halftimeSubsMade + newSubRecords.length,
            liveSubs: allSubsSoFar,
            ...(halftime.phase === 'extra_time' ? { etFirstHalfResult: updatedResult } : {}),
            fullMatchResult: updatedResult,
          },
        },
      };
    }

    case 'APPLY_LIVE_TOUCHLINE_DIRECTIVES': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      if (
        (state.phase !== 'season' && state.phase !== 'ucl') ||
        !season ||
        !halftime
      ) {
        return state;
      }

      const { minute, directives, firstHalfStarters, halftimeSubIds, liveMoraleAverage, roleChangeNote, roleChange } =
        action.payload;

      const effectiveChangeMinute =
        halftime.phase === 'halftime'
          ? 45
          : halftime.phase === 'extra_time_break'
            ? 90
            : halftime.phase === 'extra_time_ht'
              ? 105
              : minute;
      const currentSegmentTactic =
        halftime.fullMatchResult
          ? halftime.isUserHome
            ? halftime.fullMatchResult.homeTactic
            : halftime.fullMatchResult.awayTactic
          : halftime.userTacticAtKickoff;
      const nextTimeline = appendTouchlineSegment(
        halftime.touchlineTimeline,
        effectiveChangeMinute,
        directives,
        currentSegmentTactic,
        halftime.userTacticAtKickoff,
      );
      // v12.78 my interventions as they landed (the post-match report reads the play either side)
      const nextInterventionLog = [
        ...(halftime.interventionLog ?? []),
        ...diffTouchlineInterventions({
          prev: halftime.touchlineDirectives,
          next: directives,
          minute: effectiveChangeMinute,
          nameOf: (id) =>
            [...state.starters, ...state.bench].find((p) => p?.id === id)?.name ?? null,
        }),
        ...(roleChangeNote
          ? [
              {
                minute: effectiveChangeMinute,
                kind: 'role' as const,
                label: roleChangeNote,
                ...(roleChange ? { playerId: roleChange.playerId, roleId: roleChange.roleId } : {}),
              },
            ]
          : []),
      ];

      // In locker rooms (halftime / ET breaks), just persist the directive & timeline for kickoff
      if (
        halftime.phase === 'halftime' ||
        halftime.phase === 'extra_time_break' ||
        halftime.phase === 'extra_time_ht' ||
        halftime.phase === 'penalties'
      ) {
        return {
          ...state,
          season: {
            ...season,
            liveHalftime: {
              ...halftime,
              touchlineDirectives: directives,
              touchlineTimeline: nextTimeline,
              interventionLog: nextInterventionLog,
            },
          },
        };
      }

      const filledStarters = state.starters.filter(
        (p): p is Player => p !== null,
      );
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const activeClubs =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.clubs
          : season.clubs;
      const activeAiRosters =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.aiRosters
          : season.aiRosters;
      const activeStandings =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.standings
          : season.standings;

      const userTactic = currentSegmentTactic;

      const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
        userClubName: state.userClub.name,
        formation: state.formation,
        starters: filledStarters,
        tactic: userTactic,
        managerTraitId: state.manager.traitId,
        season,
      });

      const clubsById: Record<string, Club> = {};
      for (const c of activeClubs) {
        clubsById[c.id] =
          c.id === USER_CLUB_ID
            ? {
                ...c,
                formation: state.formation,
                att: ratings.att,
                mid: ratings.mid,
                def: ratings.def,
              }
            : c;
      }

      const oppId = halftime.isUserHome
        ? halftime.awayTeamId
        : halftime.homeTeamId;
      const oppIdx = activeStandings.findIndex((r) => r.teamId === oppId);
      const { ownedIds: tlOwnedIds, excludeIds: tlExcludeIds } =
        buildUserExclusionSets(
          filledStarters,
          filledBench,
          season.departedPlayerIds,
        );
      const safeOppRoster = buildSafeOpponentLiveRoster({
        club: clubsById[oppId],
        baseRoster: activeAiRosters[oppId] ?? [],
        conditionMap: season.playerConditions,
        ownedIds: tlOwnedIds,
        excludeIds: tlExcludeIds,
      });

      const allSubsSoFar = halftime.liveSubs ?? [];
      const userContext = {
        userClubId: USER_CLUB_ID,
        starters: filledStarters,
        bench: filledBench,
        formation: state.formation,
        tactic: userTactic,
        chemistry: chem.total,
        ratings,
        slotSynergies: chem.slotSynergies,
        managerTraitId: state.manager.traitId,
        staffCoachId,
        tacticalHistory: season.tacticalAdaptation?.history,
        competition: halftime.competition,
        opponentRank: oppIdx === -1 ? undefined : oppIdx + 1,
        isBigKnockout:
          (halftime.competition === 'cup' &&
            /(준결승|결승)/.test(halftime.competitionLabel ?? '')) ||
          (halftime.competition === 'ucl' &&
            /(16강|8강|4강|준결승|결승|플레이오프)/.test(
              halftime.competitionLabel ?? '',
            )),
        halftimeSubIds,
        firstHalfStarters,
        liveSubs: allSubsSoFar,
        touchlineDirectives: directives,
        touchlineTimeline: nextTimeline,
        liveMoraleAverage,
        liveFromMinute: minute,
        staminaSnapshotByPlayerId: halftime.staminaSnapshotByPlayerId,
        staminaSnapshotMinute: halftime.staminaSnapshotMinute,
        playerTactics: state.playerTactics,
        teamStyle: state.teamStyle,
        roleFamiliarity: adaptLiveRoleFamiliarity(season.roleFamiliarity, nextInterventionLog, resolveManagerCommandProfile({ traitId: state.manager.traitId, staffCoachId: season.staffCoach?.hiredCoachId ?? null })),
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
      };

      const homeClub = clubsById[halftime.homeTeamId];
      const awayClub = clubsById[halftime.awayTeamId];
      const homeRoster = halftime.isUserHome ? filledStarters : safeOppRoster;
      const awayRoster = halftime.isUserHome ? safeOppRoster : filledStarters;

      if (halftime.phase === 'first_half') {
        const updatedHalftime = resimulateRemainingFirstHalf({
          rng: liveMatchRng(halftime, `r1-${minute}`),
          halftime,
          fromMinute: minute,
          homeClub,
          awayClub,
          homeRoster,
          awayRoster,
          userContext,
        });
        return {
          ...state,
          season: {
            ...season,
            liveHalftime: {
              ...updatedHalftime,
              touchlineDirectives: directives,
              touchlineTimeline: nextTimeline,
              interventionLog: nextInterventionLog,
            },
          },
        };
      }

      if (halftime.phase === 'second_half' && halftime.fullMatchResult) {
        const updatedResult = resimulateRemainingSecondHalf({
          rng: liveMatchRng(halftime, `r2-${minute}`),
          halftime: {
            ...halftime,
            touchlineDirectives: directives,
            touchlineTimeline: nextTimeline,
            interventionLog: nextInterventionLog,
          },
          currentResult: halftime.fullMatchResult,
          fromMinute: minute,
          newSubs: [],
          allSubsSoFar,
          homeClub,
          awayClub,
          homeRoster,
          awayRoster,
          userContext,
        });
        return {
          ...state,
          season: {
            ...season,
            liveHalftime: {
              ...halftime,
              touchlineDirectives: directives,
              touchlineTimeline: nextTimeline,
              interventionLog: nextInterventionLog,
              fullMatchResult: updatedResult,
            },
          },
        };
      }

      if (
        (halftime.phase === 'extra_time' || halftime.phase === 'extra_time_2') &&
        halftime.fullMatchResult
      ) {
        const endMinute: 105 | 120 = halftime.phase === 'extra_time' ? 105 : 120;
        const updatedEtResult = resimulateRemainingExtraTime({
          rng: liveMatchRng(halftime, `ret-${minute}`),
          halftime: {
            ...halftime,
            touchlineDirectives: directives,
            touchlineTimeline: nextTimeline,
            interventionLog: nextInterventionLog,
          },
          currentResult: halftime.fullMatchResult,
          fromMinute: minute,
          endMinute,
          homeClub,
          awayClub,
          homeRoster,
          awayRoster,
          userContext,
        });
        return {
          ...state,
          season: {
            ...season,
            liveHalftime: {
              ...halftime,
              touchlineDirectives: directives,
              touchlineTimeline: nextTimeline,
              interventionLog: nextInterventionLog,
              ...(halftime.phase === 'extra_time'
                ? { etFirstHalfResult: updatedEtResult }
                : {}),
              fullMatchResult: updatedEtResult,
            },
          },
        };
      }

      return {
        ...state,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            touchlineDirectives: directives,
            touchlineTimeline: nextTimeline,
            interventionLog: nextInterventionLog,
          },
        },
      };
    }

    case 'ENTER_EXTRA_TIME_BREAK': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      if (!season || !halftime || !halftime.fullMatchResult) return state;
      const staffCoachId = season.staffCoach?.hiredCoachId ?? null;
      const played2ndTactic = halftime.isUserHome
        ? halftime.fullMatchResult.homeTactic
        : halftime.fullMatchResult.awayTactic;
      const enteredAt90: Record<string, number> = {};
      for (const rec of halftime.liveSubs ?? []) {
        enteredAt90[rec.inPlayerId] = rec.minute;
      }
      const frozen90 =
        halftime.staminaSnapshotMinute === 90 && halftime.staminaSnapshotByPlayerId
          ? halftime.staminaSnapshotByPlayerId
          : captureLineupStaminaSnapshot({
              starters: state.starters,
              formation: state.formation,
              tactic: played2ndTactic,
              teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(played2ndTactic, state.teamStyle),
              minute: 90,
              enteredAtMinute: enteredAt90,
              prevSnapshot: halftime.staminaSnapshotByPlayerId,
              prevSnapshotMinute: halftime.staminaSnapshotMinute,
              managerTraitId: state.manager.traitId,
              staffCoachId,
              tempoMode: halftime.touchlineDirectives?.tempo ?? 'balanced',
              manMarkMarkerId:
                halftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
              touchlineTimeline: halftime.touchlineTimeline,
            });
      return {
        ...state,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            phase: 'extra_time_break',
            staminaSnapshotByPlayerId: frozen90,
            staminaSnapshotMinute: 90,
          },
        },
      };
    }

    case 'START_EXTRA_TIME_BROADCAST': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      const baseResult = halftime?.fullMatchResult ?? null;
      if (!season || !halftime || !baseResult) return state;

      const nextStarters = [...state.starters];
      const nextBench = [...state.bench];
      const extraSubRecords: LiveSubRecord[] = [];
      const extraSubIds: string[] = (halftime.liveSubs ?? [])
        .filter((r) => r.minute >= 90)
        .map((r) => r.inPlayerId);

      // Legacy fallback: allow passing a direct extraSub if caller supplied one
      const extraSub = action.payload?.extraSub;
      if (extraSub && halftime.halftimeSubsMade < MAX_MATCH_SUBS + 1) {
        const outP = nextStarters[extraSub.starterIndex];
        const inP = nextBench[extraSub.benchIndex];
        if (outP && inP && !isPlayerUnavailable(season.playerConditions?.[inP.id])) {
          nextStarters[extraSub.starterIndex] = inP;
          nextBench[extraSub.benchIndex] = outP;
          extraSubIds.push(inP.id);
          extraSubRecords.push({
            minute: 90,
            outPlayerId: outP.id,
            outPlayerName: outP.name,
            inPlayerId: inP.id,
            inPlayerName: inP.name,
            slotIndex: extraSub.starterIndex,
          });
        }
      }

      const filledStarters = nextStarters.filter((p): p is Player => p !== null);
      const filledBench = nextBench.filter((p): p is Player => p !== null);
      const userTactic =
        action.payload?.etTactic ??
        (halftime.isUserHome ? baseResult.homeTactic : baseResult.awayTactic);

      const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
        userClubName: state.userClub.name,
        formation: state.formation,
        starters: filledStarters,
        tactic: userTactic,
        managerTraitId: state.manager.traitId,
        season,
      });

      const activeClubs =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.clubs
          : season.clubs;
      const activeAiRosters =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.aiRosters
          : season.aiRosters;

      const clubsById: Record<string, Club> = {};
      for (const c of activeClubs) {
        clubsById[c.id] =
          c.id === USER_CLUB_ID
            ? {
                ...c,
                formation: state.formation,
                att: ratings.att,
                mid: ratings.mid,
                def: ratings.def,
              }
            : c;
      }

      const allSubsSoFar = [...(halftime.liveSubs ?? []), ...extraSubRecords];
      const et1OppId = halftime.isUserHome
        ? halftime.awayTeamId
        : halftime.homeTeamId;
      const { ownedIds: et1OwnedIds, excludeIds: et1ExcludeIds } =
        buildUserExclusionSets(
          filledStarters,
          filledBench,
          season.departedPlayerIds,
        );
      const safeEt1OppRoster = buildSafeOpponentLiveRoster({
        club: clubsById[et1OppId],
        baseRoster: activeAiRosters[et1OppId] ?? [],
        conditionMap: season.playerConditions,
        ownedIds: et1OwnedIds,
        excludeIds: et1ExcludeIds,
      });
      const enteredAt90: Record<string, number> = {};
      for (const rec of allSubsSoFar) {
        enteredAt90[rec.inPlayerId] = rec.minute;
      }
      const played2ndTactic = halftime.isUserHome
        ? baseResult.homeTactic
        : baseResult.awayTactic;
      const frozen90 =
        halftime.staminaSnapshotMinute === 90 && halftime.staminaSnapshotByPlayerId
          ? halftime.staminaSnapshotByPlayerId
          : captureLineupStaminaSnapshot({
              starters: state.starters,
              formation: state.formation,
              tactic: played2ndTactic,
              teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(played2ndTactic, state.teamStyle),
              minute: 90,
              enteredAtMinute: enteredAt90,
              prevSnapshot: halftime.staminaSnapshotByPlayerId,
              prevSnapshotMinute: halftime.staminaSnapshotMinute,
              managerTraitId: state.manager.traitId,
              staffCoachId,
              tempoMode: halftime.touchlineDirectives?.tempo ?? 'balanced',
              manMarkMarkerId:
                halftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
              touchlineTimeline: halftime.touchlineTimeline,
            });
      const nextTimeline = appendTacticSegment(
        halftime.touchlineTimeline,
        90,
        userTactic,
        halftime.userTacticAtKickoff,
        halftime.touchlineDirectives,
      );
      const et1Result = simulateExtraTimeFirstHalf({
        rng: liveMatchRng(halftime, 'et1'),
        baseResult,
        homeClub: clubsById[halftime.homeTeamId],
        awayClub: clubsById[halftime.awayTeamId],
        homeRoster: halftime.isUserHome ? filledStarters : safeEt1OppRoster,
        awayRoster: halftime.isUserHome ? safeEt1OppRoster : filledStarters,
        userContext: {
          userClubId: USER_CLUB_ID,
          starters: filledStarters,
          bench: filledBench,
          formation: state.formation,
          tactic: userTactic,
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: state.manager.traitId,
          staffCoachId,
          competition: halftime.competition,
          halftimeSubIds: action.payload?.halftimeSubIds,
          firstHalfStarters: action.payload?.firstHalfStarters,
          liveSubs: allSubsSoFar,
          touchlineDirectives: halftime.touchlineDirectives,
          touchlineTimeline: nextTimeline,
          staminaSnapshotByPlayerId: frozen90,
          staminaSnapshotMinute: 90,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
          roleFamiliarity: adaptLiveRoleFamiliarity(season.roleFamiliarity, halftime.interventionLog, resolveManagerCommandProfile({ traitId: state.manager.traitId, staffCoachId: season.staffCoach?.hiredCoachId ?? null })),
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
        },
        extraTimeSubIds: extraSubIds,
      });

      return {
        ...state,
        starters: nextStarters,
        bench: nextBench,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            halftimeSubsMade: halftime.halftimeSubsMade + extraSubRecords.length,
            liveSubs: allSubsSoFar,
            phase: 'extra_time',
            touchlineTimeline: nextTimeline,
            staminaSnapshotByPlayerId: frozen90,
            staminaSnapshotMinute: 90,
            etFirstHalfResult: et1Result,
            fullMatchResult: et1Result,
            // v12.87 the counts the extra-time first half kicks off from (its pitch starts there)
            etBaseMetrics: { at90: livePeriodMetricsOf(baseResult) },
          },
        },
      };
    }

    case 'ENTER_ET_HALFTIME_LOCKER': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      if (!season || !halftime || !halftime.fullMatchResult) return state;
      const staffCoachId = season.staffCoach?.hiredCoachId ?? null;
      const playedEt1Tactic = halftime.isUserHome
        ? halftime.fullMatchResult.homeTactic
        : halftime.fullMatchResult.awayTactic;
      const enteredAt105: Record<string, number> = {};
      for (const rec of halftime.liveSubs ?? []) {
        enteredAt105[rec.inPlayerId] = rec.minute;
      }
      const frozen105 =
        halftime.staminaSnapshotMinute === 105 && halftime.staminaSnapshotByPlayerId
          ? halftime.staminaSnapshotByPlayerId
          : captureLineupStaminaSnapshot({
              starters: state.starters,
              formation: state.formation,
              tactic: playedEt1Tactic,
              teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(playedEt1Tactic, state.teamStyle),
              minute: 105,
              enteredAtMinute: enteredAt105,
              prevSnapshot: halftime.staminaSnapshotByPlayerId,
              prevSnapshotMinute: halftime.staminaSnapshotMinute,
              managerTraitId: state.manager.traitId,
              staffCoachId,
              tempoMode: halftime.touchlineDirectives?.tempo ?? 'balanced',
              manMarkMarkerId:
                halftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
              touchlineTimeline: halftime.touchlineTimeline,
            });
      return {
        ...state,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            phase: 'extra_time_ht',
            staminaSnapshotByPlayerId: frozen105,
            staminaSnapshotMinute: 105,
          },
        },
      };
    }

    case 'START_ET_SECOND_HALF_BROADCAST': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      const et1Result =
        halftime?.etFirstHalfResult ?? halftime?.fullMatchResult ?? null;
      if (!season || !halftime || !et1Result) return state;

      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const userTactic =
        action.payload?.etTactic ??
        (halftime.isUserHome ? et1Result.homeTactic : et1Result.awayTactic);

      const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
        userClubName: state.userClub.name,
        formation: state.formation,
        starters: filledStarters,
        tactic: userTactic,
        managerTraitId: state.manager.traitId,
        season,
      });

      const activeClubs =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.clubs
          : season.clubs;
      const activeAiRosters =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.aiRosters
          : season.aiRosters;

      const clubsById: Record<string, Club> = {};
      for (const c of activeClubs) {
        clubsById[c.id] =
          c.id === USER_CLUB_ID
            ? {
                ...c,
                formation: state.formation,
                att: ratings.att,
                mid: ratings.mid,
                def: ratings.def,
              }
            : c;
      }

      const allSubsSoFar = halftime.liveSubs ?? [];
      const extraTimeSubIds = allSubsSoFar
        .filter((r) => r.minute >= 90)
        .map((r) => r.inPlayerId);
      const et2OppId = halftime.isUserHome
        ? halftime.awayTeamId
        : halftime.homeTeamId;
      const { ownedIds: et2OwnedIds, excludeIds: et2ExcludeIds } =
        buildUserExclusionSets(
          filledStarters,
          filledBench,
          season.departedPlayerIds,
        );
      const safeEt2OppRoster = buildSafeOpponentLiveRoster({
        club: clubsById[et2OppId],
        baseRoster: activeAiRosters[et2OppId] ?? [],
        conditionMap: season.playerConditions,
        ownedIds: et2OwnedIds,
        excludeIds: et2ExcludeIds,
      });

      const enteredAt105: Record<string, number> = {};
      for (const rec of allSubsSoFar) {
        enteredAt105[rec.inPlayerId] = rec.minute;
      }
      const playedEt1Tactic = halftime.isUserHome
        ? et1Result.homeTactic
        : et1Result.awayTactic;
      const frozen105 =
        halftime.staminaSnapshotMinute === 105 && halftime.staminaSnapshotByPlayerId
          ? halftime.staminaSnapshotByPlayerId
          : captureLineupStaminaSnapshot({
              starters: state.starters,
              formation: state.formation,
              tactic: playedEt1Tactic,
              teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(playedEt1Tactic, state.teamStyle),
              minute: 105,
              enteredAtMinute: enteredAt105,
              prevSnapshot: halftime.staminaSnapshotByPlayerId,
              prevSnapshotMinute: halftime.staminaSnapshotMinute,
              managerTraitId: state.manager.traitId,
              staffCoachId,
              tempoMode: halftime.touchlineDirectives?.tempo ?? 'balanced',
              manMarkMarkerId:
                halftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
              touchlineTimeline: halftime.touchlineTimeline,
            });
      const nextTimeline = appendTacticSegment(
        halftime.touchlineTimeline,
        105,
        userTactic,
        halftime.userTacticAtKickoff,
        halftime.touchlineDirectives,
      );

      const et2FullResult = simulateExtraTimeSecondHalfAndPenalties({
        rng: liveMatchRng(halftime, 'et2'),
        et1Result,
        homeClub: clubsById[halftime.homeTeamId],
        awayClub: clubsById[halftime.awayTeamId],
        homeRoster: halftime.isUserHome ? filledStarters : safeEt2OppRoster,
        awayRoster: halftime.isUserHome ? safeEt2OppRoster : filledStarters,
        userContext: {
          userClubId: USER_CLUB_ID,
          starters: filledStarters,
          bench: filledBench,
          formation: state.formation,
          tactic: userTactic,
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: state.manager.traitId,
          staffCoachId,
          competition: halftime.competition,
          halftimeSubIds: action.payload?.halftimeSubIds,
          firstHalfStarters: action.payload?.firstHalfStarters,
          liveSubs: allSubsSoFar,
          touchlineDirectives: halftime.touchlineDirectives,
          touchlineTimeline: nextTimeline,
          staminaSnapshotByPlayerId: frozen105,
          staminaSnapshotMinute: 105,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
          roleFamiliarity: adaptLiveRoleFamiliarity(season.roleFamiliarity, halftime.interventionLog, resolveManagerCommandProfile({ traitId: state.manager.traitId, staffCoachId: season.staffCoach?.hiredCoachId ?? null })),
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
        },
        aggHomeBeforeMatch: halftime.aggHomeBeforeMatch,
        aggAwayBeforeMatch: halftime.aggAwayBeforeMatch,
        awayGoalsRule: halftime.awayGoalsRule,
        extraTimeSubIds,
      });

      return {
        ...state,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            phase: 'extra_time_2',
            touchlineTimeline: nextTimeline,
            staminaSnapshotByPlayerId: frozen105,
            staminaSnapshotMinute: 105,
            fullMatchResult: et2FullResult,
            etBaseMetrics: { ...halftime.etBaseMetrics, at105: livePeriodMetricsOf(et1Result) },
          },
        },
      };
    }

    case 'ENTER_PENALTY_SHOOTOUT': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      if (!season || !halftime) return state;
      return {
        ...state,
        season: {
          ...season,
          liveHalftime: {
            ...halftime,
            phase: 'penalties',
          },
        },
      };
    }

    case 'COMMIT_LIVE_MATCH': {
      const season = state.season;
      const halftime = season?.liveHalftime ?? null;
      if (
        (state.phase !== 'season' && state.phase !== 'ucl') ||
        !season ||
        !halftime
      ) {
        return state;
      }

      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const activeClubs =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.clubs
          : season.clubs;
      const activeAiRosters =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.aiRosters
          : season.aiRosters;
      const activeStandings =
        halftime.competition === 'ucl' && season.ucl
          ? season.ucl.standings
          : season.standings;

      const buildClubsById = (ratings: TeamRatings) => {
        const map: Record<string, Club> = {};
        for (const c of activeClubs) {
          map[c.id] =
            c.id === USER_CLUB_ID
              ? {
                  ...c,
                  formation: state.formation,
                  att: ratings.att,
                  mid: ratings.mid,
                  def: ratings.def,
                }
              : c;
        }
        return map;
      };

      const commitOppId = halftime.isUserHome
        ? halftime.awayTeamId
        : halftime.homeTeamId;
      const { ownedIds: commitOwnedIds, excludeIds: commitExcludeIds } =
        buildUserExclusionSets(
          filledStarters,
          filledBench,
          season.departedPlayerIds,
        );
      const getSafeCommitOppRoster = (
        clubsMap: Record<string, Club>,
        includeBench = false,
      ) =>
        buildSafeOpponentLiveRoster({
          club: clubsMap[commitOppId],
          baseRoster: activeAiRosters[commitOppId] ?? [],
          conditionMap: season.playerConditions,
          ownedIds: commitOwnedIds,
          excludeIds: commitExcludeIds,
          includeBench,
        });

      if (halftime.fullMatchResult) {
        let finalRes = halftime.fullMatchResult;
        // If user clicked instant finish during ET 1st Half or 105' ET Halftime, complete ET 2nd Half + Penalties!
        if (
          halftime.phase === 'extra_time' ||
          halftime.phase === 'extra_time_ht'
        ) {
          const et1Base = halftime.etFirstHalfResult ?? finalRes;
          const userTactic =
            action.payload?.secondHalfTactic ??
            (halftime.isUserHome ? et1Base.homeTactic : et1Base.awayTactic);
          const chem = calculateChemistry(
            state.formation,
            filledStarters,
            userTactic,
            state.manager.traitId,
            undefined,
            { userClubName: state.userClub.name },
          );
          const ratings = calculateTeamRatings(
            state.formation,
            filledStarters,
            chem.total,
            state.manager.traitId,
            chem.slotSynergies,
            userTactic,
          );
          const clubsById = buildClubsById(ratings);
          const safeOppRoster = getSafeCommitOppRoster(clubsById);
          const allSubsSoFar = halftime.liveSubs ?? [];
          finalRes = simulateExtraTimeSecondHalfAndPenalties({
            rng: liveMatchRng(halftime, 'et2'),
            et1Result: et1Base,
            homeClub: clubsById[halftime.homeTeamId],
            awayClub: clubsById[halftime.awayTeamId],
            homeRoster: halftime.isUserHome ? filledStarters : safeOppRoster,
            awayRoster: halftime.isUserHome ? safeOppRoster : filledStarters,
            userContext: {
              userClubId: USER_CLUB_ID,
              starters: filledStarters,
              bench: filledBench,
              formation: state.formation,
              tactic: userTactic,
              chemistry: chem.total,
              ratings,
              slotSynergies: chem.slotSynergies,
              managerTraitId: state.manager.traitId,
              competition: halftime.competition,
              liveSubs: allSubsSoFar,
              playerTactics: state.playerTactics,
              teamStyle: state.teamStyle,
              roleFamiliarity: season.roleFamiliarity,
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
            },
            aggHomeBeforeMatch: halftime.aggHomeBeforeMatch,
            aggAwayBeforeMatch: halftime.aggAwayBeforeMatch,
            awayGoalsRule: halftime.awayGoalsRule,
            extraTimeSubIds: allSubsSoFar
              .filter((r) => r.minute >= 90)
              .map((r) => r.inPlayerId),
          });
        } else if (halftime.isKnockoutDecider && !finalRes.extraTime) {
          // If user clicked instant finish while a knockout decider was drawn at 90', resolve ET/PK cleanly!
          if (
            isTwoLegTieLevel({
              aggHomeBefore: halftime.aggHomeBeforeMatch,
              aggAwayBefore: halftime.aggAwayBeforeMatch,
              homeGoals: finalRes.homeGoals,
              awayGoals: finalRes.awayGoals,
              awayGoalsRule: halftime.awayGoalsRule,
            })
          ) {
            const userTactic =
              action.payload?.secondHalfTactic ??
              (halftime.isUserHome ? finalRes.homeTactic : finalRes.awayTactic);
            const chem = calculateChemistry(
              state.formation,
              filledStarters,
              userTactic,
              state.manager.traitId,
              undefined,
              { userClubName: state.userClub.name },
            );
            const ratings = calculateTeamRatings(
              state.formation,
              filledStarters,
              chem.total,
              state.manager.traitId,
              chem.slotSynergies,
              userTactic,
            );
            const clubsById = buildClubsById(ratings);
            const safeOppRoster = getSafeCommitOppRoster(clubsById);
            finalRes = simulateExtraTimeAndPenalties({
              rng: liveMatchRng(halftime, 'et'),
              baseResult: finalRes,
              homeClub: clubsById[halftime.homeTeamId],
              awayClub: clubsById[halftime.awayTeamId],
              homeRoster: halftime.isUserHome ? filledStarters : safeOppRoster,
              awayRoster: halftime.isUserHome ? safeOppRoster : filledStarters,
              userContext: {
                userClubId: USER_CLUB_ID,
                starters: filledStarters,
                bench: filledBench,
                formation: state.formation,
                tactic: userTactic,
                chemistry: chem.total,
                ratings,
                slotSynergies: chem.slotSynergies,
                managerTraitId: state.manager.traitId,
                competition: halftime.competition,
                liveSubs: halftime.liveSubs ?? [],
                playerTactics: state.playerTactics,
                teamStyle: state.teamStyle,
                roleFamiliarity: season.roleFamiliarity,
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
              },
              aggHomeBeforeMatch: halftime.aggHomeBeforeMatch,
              aggAwayBeforeMatch: halftime.aggAwayBeforeMatch,
              awayGoalsRule: halftime.awayGoalsRule,
            });
          }
        }
        return commitLiveMatchResult(state, finalRes);
      }

      // Instant-finish path directly from first_half or halftime (with realistic auto-subs)
      const secondHalfTactic =
        action.payload?.secondHalfTactic ?? halftime.userTacticAtKickoff;
      const chem = calculateChemistry(
        state.formation,
        filledStarters,
        secondHalfTactic,
        state.manager.traitId,
        undefined,
        { userClubName: state.userClub.name },
      );
      const ratings = calculateTeamRatings(
        state.formation,
        filledStarters,
        chem.total,
        state.manager.traitId,
        chem.slotSynergies,
        secondHalfTactic,
      );

      const clubsById = buildClubsById(ratings);
      const oppIdx = activeStandings.findIndex((r) => r.teamId === commitOppId);
      const safeOppWithBench = getSafeCommitOppRoster(clubsById, true);
      // v12.59.0 the first half was played by the kickoff XI: a man taken off at half-time keeps his
      // first-half goals / assists / minutes, and the men sent on are rated as half-time substitutes
      const instantFirstHalfStarters = (halftime.kickoffStarters ?? halftime.preMatchStarters ?? []).filter(
        (p): p is Player => p !== null,
      );
      const instantFirstHalfIds = new Set(instantFirstHalfStarters.map((p) => p.id));
      const instantHalftimeSubIds =
        instantFirstHalfStarters.length >= 11
          ? filledStarters.filter((p) => !instantFirstHalfIds.has(p.id)).map((p) => p.id)
          : [];

      let userMatchResult = simulateSecondHalf({
        rng: liveMatchRng(halftime, 'h2'),
        halftime,
        homeClub: clubsById[halftime.homeTeamId],
        awayClub: clubsById[halftime.awayTeamId],
        homeRoster: halftime.isUserHome ? filledStarters : safeOppWithBench,
        awayRoster: halftime.isUserHome ? safeOppWithBench : filledStarters,
        userContext: {
          userClubId: USER_CLUB_ID,
          starters: filledStarters,
          bench: listMatchFitPlayers(state.bench, season.playerConditions),
          formation: state.formation,
          tactic: secondHalfTactic,
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: state.manager.traitId,
          competition: halftime.competition,
          opponentRank: oppIdx === -1 ? undefined : oppIdx + 1,
          isBigKnockout:
            (halftime.competition === 'cup' && /(준결승|결승)/.test(halftime.competitionLabel ?? '')) ||
            (halftime.competition === 'ucl' && /(16강|8강|4강|준결승|결승|플레이오프)/.test(halftime.competitionLabel ?? '')),
          liveSubs: halftime.liveSubs ?? [],
          allowAutoSubs: true,
          ...(instantFirstHalfStarters.length >= 11
            ? { firstHalfStarters: instantFirstHalfStarters, halftimeSubIds: instantHalftimeSubIds }
            : {}),
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
          roleFamiliarity: season.roleFamiliarity,
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
        },
      });

      if (halftime.isKnockoutDecider) {
        if (
          isTwoLegTieLevel({
            aggHomeBefore: halftime.aggHomeBeforeMatch,
            aggAwayBefore: halftime.aggAwayBeforeMatch,
            homeGoals: userMatchResult.homeGoals,
            awayGoals: userMatchResult.awayGoals,
            awayGoalsRule: halftime.awayGoalsRule,
          })
        ) {
          const safeOppEt = getSafeCommitOppRoster(clubsById);
          userMatchResult = simulateExtraTimeAndPenalties({
            rng: liveMatchRng(halftime, 'et'),
            baseResult: userMatchResult,
            homeClub: clubsById[halftime.homeTeamId],
            awayClub: clubsById[halftime.awayTeamId],
            homeRoster: halftime.isUserHome ? filledStarters : safeOppEt,
            awayRoster: halftime.isUserHome ? safeOppEt : filledStarters,
            userContext: {
              userClubId: USER_CLUB_ID,
              starters: filledStarters,
              bench: filledBench,
              formation: state.formation,
              tactic: secondHalfTactic,
              chemistry: chem.total,
              ratings,
              managerTraitId: state.manager.traitId,
              liveSubs: halftime.liveSubs ?? [],
              playerTactics: state.playerTactics,
              teamStyle: state.teamStyle,
              roleFamiliarity: season.roleFamiliarity,
          focusedDevelopmentPlayerIds: season.focusedDevelopmentPlayerIds,
            },
            aggHomeBeforeMatch: halftime.aggHomeBeforeMatch,
            aggAwayBeforeMatch: halftime.aggAwayBeforeMatch,
            awayGoalsRule: halftime.awayGoalsRule,
          });
        }
      }

      return commitLiveMatchResult(state, userMatchResult);
    }

    case 'START_SOLO_STREAM_MATCH': {
      if ((state.phase !== 'season' && state.phase !== 'ucl') || !state.season) {
        return state;
      }
      if (
        state.season.transferMarket.isOpen ||
        state.season.liveHalftime ||
        Boolean(state.season.staffCoach?.pendingSelection) ||
        (state.season.pendingInjuryAlerts?.length ?? 0) > 0 ||
        (state.season.pendingAwakeningAlerts?.length ?? 0) > 0 ||
        (state.season.pendingPremonitionAlerts?.length ?? 0) > 0 ||
        Boolean(state.season.tacticalAdaptation?.pendingAlert) ||
        Boolean(state.season.managerEvents?.activeEvent) ||
        Boolean(state.season.managerEvents?.lastResolution)
      ) {
        return state;
      }

      if (
        action.payload?.stopAtSpotlight &&
        shouldBlockSkipForSpotlight(
          evaluateNextUpcomingSpotlightForState({
            phase: state.phase,
            season: state.season,
            dynasty: state.dynasty,
            starters: state.starters,
            bench: state.bench,
            isStoryMode: Boolean(state.storyMode),
          }),
          { isStoryMode: Boolean(state.storyMode) },
        )
      ) {
        return state;
      }

      let next = gameReducer(state, { type: 'START_LIVE_MATCH' });
      const ht1 = next.season?.liveHalftime;
      if (next === state || !ht1) return state;

      const filledStarters = next.starters.filter((p): p is Player => p !== null);
      next = gameReducer(next, {
        type: 'START_SECOND_HALF_BROADCAST',
        payload: {
          secondHalfTactic: ht1.userTacticAtKickoff,
          subPlayerIds: [],
          firstHalfStarters: filledStarters,
        },
      });
      const ht2 = next.season?.liveHalftime;
      const res90 = ht2?.fullMatchResult;
      if (!next.season || !ht2 || !res90) return state;

      // Preserve the 90-minute result before precomputing ET so mid-2nd-half takeover can play fresh ET/subs
      const streamResult90 = res90;
      if (
        ht2.isKnockoutDecider &&
        isTwoLegTieLevel({
          aggHomeBefore: ht2.aggHomeBeforeMatch,
          aggAwayBefore: ht2.aggAwayBeforeMatch,
          homeGoals: res90.homeGoals,
          awayGoals: res90.awayGoals,
          awayGoalsRule: ht2.awayGoalsRule,
        })
      ) {
        next = gameReducer(next, {
          type: 'START_EXTRA_TIME_BROADCAST',
          payload: {
            etTactic: ht2.userTacticAtKickoff,
            firstHalfStarters: filledStarters,
            halftimeSubIds: [],
          },
        });
        next = gameReducer(next, {
          type: 'START_ET_SECOND_HALF_BROADCAST',
          payload: {
            etTactic: ht2.userTacticAtKickoff,
            firstHalfStarters: filledStarters,
            halftimeSubIds: [],
          },
        });
      }

      if (!next.season?.liveHalftime) return state;
      return {
        ...next,
        season: {
          ...next.season,
          liveHalftime: {
            ...next.season.liveHalftime,
            streamAutoMode: true,
            streamResult90,
          },
        },
      };
    }

    case 'ENTER_LIVE_BROADCAST_FROM_STREAM': {
      const season = state.season;
      const ht = season?.liveHalftime ?? null;
      if (!season || !ht || !ht.streamAutoMode) return state;

      const rawMinute = Math.max(0, Math.floor(action.payload.minute));
      const inPenalties = Boolean(action.payload.inPenalties);
      const hasPenalties = Boolean(ht.fullMatchResult?.extraTime?.penalties);
      const hasExtraTime = Boolean(ht.fullMatchResult?.extraTime);

      if (inPenalties && hasPenalties) {
        return {
          ...state,
          season: {
            ...season,
            liveHalftime: {
              ...ht,
              streamAutoMode: false,
              phase: 'penalties',
              resumeFromMinute: 120,
            },
          },
        };
      }

      if (rawMinute < 45) {
        // Re-entering in 1st half: discard precomputed 2nd half so halftime tactics & subs truly affect the 2nd half!
        return {
          ...state,
          season: {
            ...season,
            liveHalftime: {
              ...ht,
              streamAutoMode: false,
              phase: 'first_half',
              resumeFromMinute: rawMinute,
              fullMatchResult: undefined,
              etFirstHalfResult: undefined,
              etBaseMetrics: undefined,
              streamResult90: undefined,
            },
          },
        };
      }

      if (rawMinute < 90 || !hasExtraTime) {
        const clampedMin = Math.max(46, Math.min(89, rawMinute));
        return {
          ...state,
          season: {
            ...season,
            liveHalftime: {
              ...ht,
              streamAutoMode: false,
              phase: 'second_half',
              resumeFromMinute: clampedMin,
              fullMatchResult: ht.streamResult90 ?? ht.fullMatchResult,
              etFirstHalfResult: undefined,
              etBaseMetrics: undefined,
            },
          },
        };
      }

      if (rawMinute < 105 && ht.etFirstHalfResult) {
        return {
          ...state,
          season: {
            ...season,
            liveHalftime: {
              ...ht,
              streamAutoMode: false,
              phase: 'extra_time',
              resumeFromMinute: Math.max(91, rawMinute),
              fullMatchResult: ht.etFirstHalfResult,
            },
          },
        };
      }

      return {
        ...state,
        season: {
          ...season,
          liveHalftime: {
            ...ht,
            streamAutoMode: false,
            phase: 'extra_time_2',
            resumeFromMinute: Math.max(106, Math.min(119, rawMinute)),
          },
        },
      };
    }

    case 'CANCEL_SOLO_STREAM_MATCH': {
      // Anti-save-scum: once a stream match has kicked off, stopping mid-match settles
      // the in-progress match result instead of wiping liveHalftime for infinite retries.
      if (!state.season?.liveHalftime?.streamAutoMode) return state;
      return gameReducer(state, { type: 'COMMIT_LIVE_MATCH' });
    }

    case 'ABORT_STREAM_AND_START_LIVE_2D': {
      if ((state.phase !== 'season' && state.phase !== 'ucl') || !state.season) {
        return state;
      }
      if (state.season.transferMarket.isOpen) return state;
      const existing = state.season.liveHalftime;
      // Already inside an active 2D broadcast: never double-start
      if (existing && !existing.streamAutoMode) {
        return state;
      }
      // Anti-save-scum: if a stream match is already in progress, transition directly
      // into 2D broadcast preserving its pre-simulated score & events (never re-roll from 0').
      if (existing && existing.streamAutoMode) {
        const resumeMinute = Math.max(
          0,
          Math.floor(action.payload?.minute ?? 46),
        );
        return gameReducer(state, {
          type: 'ENTER_LIVE_BROADCAST_FROM_STREAM',
          payload: {
            minute: resumeMinute,
            inPenalties: Boolean(action.payload?.inPenalties),
          },
        });
      }
      return gameReducer(state, { type: 'START_LIVE_MATCH' });
    }

    case 'SIMULATE_SINGLE_MATCH_INSTANT': {
      if ((state.phase !== 'season' && state.phase !== 'ucl') || !state.season) {
        return state;
      }
      if (
        state.season.transferMarket.isOpen ||
        state.season.liveHalftime ||
        (state.season.pendingInjuryAlerts?.length ?? 0) > 0 ||
        Boolean(state.season.managerEvents?.activeEvent) ||
        Boolean(state.season.managerEvents?.lastResolution)
      ) {
        return state;
      }

      if (
        action.payload?.stopAtSpotlight &&
        shouldBlockSkipForSpotlight(
          evaluateNextUpcomingSpotlightForState({
            phase: state.phase,
            season: state.season,
            dynasty: state.dynasty,
            starters: state.starters,
            bench: state.bench,
            isStoryMode: Boolean(state.storyMode),
          }),
          { isStoryMode: Boolean(state.storyMode) },
        )
      ) {
        return state;
      }

      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const activeTactic = resolveSkipMatchTactic(
        state.season,
        state.formation,
        state.manager.traitId,
      );

      // UCL 1-match skip
      if (state.phase === 'ucl' && state.season.ucl) {
        const ucl = state.season.ucl;
        if (ucl.stage === 'special_transfer' || ucl.completed) return state;

        const workingConditions: PlayerConditionMap = {
          ...state.season.playerConditions,
        };
        const teamMorale = state.season.managerEvents?.teamMorale ?? 0;
        const side = resolveMatchdaySide({
          starters: state.starters,
          bench: state.bench,
          conditionMap: workingConditions,
          formation: state.formation,
          managerTraitId: state.manager.traitId,
          playerTactics: state.playerTactics,
        });
        const effectiveUserStarters = applyUserMatchEffects(
          side.starters,
          workingConditions,
          teamMorale,
          state.season.monthlyAwards,
        );
        const effectiveUserBench = applyUserMatchEffects(
          side.fitBench,
          workingConditions,
          teamMorale,
          state.season.monthlyAwards,
        );
        const { ownedIds, excludeIds } = buildUserExclusionSets(
          filledStarters,
          filledBench,
          state.season.departedPlayerIds,
        );

        const { chem, ratings, staffCoachId } = computeUserChemAndRatings({
          userClubName: state.userClub.name,
          formation: state.formation,
          starters: effectiveUserStarters,
          tactic: activeTactic,
          managerTraitId: state.manager.traitId,
          season: state.season,
        });
        const syncedUcl = {
          ...ucl,
          clubs: ucl.clubs.map((c) =>
            c.id === USER_CLUB_ID
              ? {
                  ...c,
                  formation: state.formation,
                  defaultTactic: state.season!.defaultTactic,
                  att: ratings.att,
                  mid: ratings.mid,
                  def: ratings.def,
                }
              : c,
          ),
        };
        const nextUclFixture =
          syncedUcl.stage === 'league_phase'
            ? findNextUserUclLeaguePhaseFixture(syncedUcl, USER_CLUB_ID)
            : (getUserKnockoutFixtureInfo(syncedUcl, USER_CLUB_ID)?.fixture ?? null);
        const uclOppId = nextUclFixture
          ? nextUclFixture.homeTeamId === USER_CLUB_ID
            ? nextUclFixture.awayTeamId
            : nextUclFixture.homeTeamId
          : null;
        const uclOppClub = uclOppId
          ? syncedUcl.clubs.find((c) => c.id === uclOppId) ?? null
          : null;
        const uclSpotlight = uclOppClub
          ? evaluateBigMatchSpotlight({
              season: state.season,
              dynasty: state.dynasty,
              userSquad: [...filledStarters, ...filledBench],
              opponentClub: uclOppClub,
              opponentRoster: syncedUcl.aiRosters[uclOppClub.id] ?? [],
              competition: 'ucl',
              round: nextUclFixture?.round ?? syncedUcl.leaguePhaseRound + 1,
              uclStage: syncedUcl.stage,
              uclLeg: syncedUcl.stage === 'final' ? null : syncedUcl.knockoutLeg,
              isStoryMode: Boolean(state.storyMode),
            })
          : null;
        const userCtx = {
          userClubId: USER_CLUB_ID,
          starters: effectiveUserStarters,
          bench: effectiveUserBench,
          formation: state.formation,
          tactic: activeTactic,
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: state.manager.traitId,
          staffCoachId,
          tacticalHistory: state.season.tacticalAdaptation?.history,
          competition: 'ucl' as const,
          allowAutoSubs: true,
          playerTactics: side.playerTactics,
          teamStyle: state.teamStyle,
          roleFamiliarity: state.season.roleFamiliarity,
          focusedDevelopmentPlayerIds: state.season.focusedDevelopmentPlayerIds,
          preMatchGambit: null,
          spotlightInfo: uclSpotlight,
        };

        const res =
          syncedUcl.stage === 'league_phase'
            ? simulateUclLeaguePhaseRound({
                ucl: syncedUcl,
                uclPlayerStats: state.season.uclPlayerStats,
                userContext: userCtx,
                conditionMap: workingConditions,
                excludeIds,
                ownedIds,
              })
            : advanceUclKnockoutLeg({
                ucl: syncedUcl,
                uclPlayerStats: state.season.uclPlayerStats,
                userContext: userCtx,
                conditionMap: workingConditions,
                excludeIds,
                ownedIds,
              });

        const uclSpotlightPatch = res.userResult
          ? recordCompletedSpotlightMatch(state.season, uclSpotlight)
          : {};

        const interimSeason: SeasonState = {
          ...state.season,
          ...uclSpotlightPatch,
          ucl: res.ucl,
          uclPlayerStats: res.uclPlayerStats,
          userUclMatchHistory: res.userResult
            ? [...state.season.userUclMatchHistory, res.userResult]
            : state.season.userUclMatchHistory,
          lastUserMatch: res.userResult ?? state.season.lastUserMatch,
          nextMatchTactic: null,
          nextMatchGambit: null,
          achievementTrackers: res.userResult
            ? updateTrackersForUserMatch(
                state.season.achievementTrackers,
                res.userResult,
              )
            : state.season.achievementTrackers,
          playerConditions: workingConditions,
        };

        const postCond = res.userResult
          ? applyPostUserMatchConditionAndEvents({
              season: interimSeason,
              workingConditions,
              formation: state.formation,
              tactic: activeTactic,
              managerTraitId: state.manager.traitId,
              starters: side.starterSlots,
              bench: side.benchSlots,
              savedStarters: state.starters,
              userMatchResult: res.userResult,
              competition: 'ucl',
              round: res.ucl.leaguePhaseRound,
              isShortRest: true,
              teamName: state.userClub.name,
              managerName: state.manager.name,
              // 리그 페이즈 연속 스킵 중에는 감독 이벤트를 마지막 라운드로 미룬다.
              allowEventTrigger:
                !action.payload?.deferManagerEvents ||
                res.ucl.stage !== 'league_phase' ||
                res.ucl.leaguePhaseRound >= 8,
              isStoryMode: Boolean(state.storyMode),
              dynasty: state.dynasty,
              isSmallClub: state.clubTier === 'small',
              dynastyUsedCommercialIds: state.dynasty?.usedCommercialEventIds ?? [],
              playerTactics: state.playerTactics,
            })
          : null;

        return {
          ...state,
          season: noteCoachVariation(
            state.season,
            postCond
              ? noteInjuryCovers(
                  mergePostMatchUpdatesToSeason(interimSeason, postCond),
                  side.covers,
                  state.formation,
                )
              : {
                  ...interimSeason,
                  playerConditions: workingConditions,
                },
            activeTactic,
          ),
        };
      }

      // Domestic Cup 1-match skip when cup match is pending
      if (state.season.cup?.pendingStage) {
        const nextSeason = syncCupAfterRound({
          season: state.season,
          formation: state.formation,
          tactic: activeTactic,
          managerTraitId: state.manager.traitId,
          starters: filledStarters,
          bench: filledBench,
          autoResolveUserMatches: true,
          rawStarters: state.starters,
          rawBench: state.bench,
          teamName: state.userClub.name,
          managerName: state.manager.name,
          allowEventTrigger: true,
          isStoryMode: Boolean(state.storyMode),
          dynasty: state.dynasty,
          isSmallClub: state.clubTier === 'small',
          dynastyUsedCommercialIds: state.dynasty?.usedCommercialEventIds ?? [],
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
        });
        return {
          ...state,
          season: {
            ...noteCoachVariation(state.season, nextSeason, activeTactic),
            nextMatchTactic: null,
            nextMatchGambit: null,
          },
        };
      }

      if (state.season.currentRound >= state.season.totalRounds) {
        return finalizeSeasonIfEnded(state);
      }

      let nextSeason = simulateFullSingleRound(
        state.season,
        state.formation,
        activeTactic,
        state.manager.traitId,
        filledStarters,
        filledBench,
        {
          rawStarters: state.starters,
          rawBench: state.bench,
          teamName: state.userClub.name,
          managerName: state.manager.name,
          allowEventTrigger: true,
          isStoryMode: Boolean(state.storyMode),
          dynasty: state.dynasty,
          isSmallClub: state.clubTier === 'small',
          dynastyUsedCommercialIds: state.dynasty?.usedCommercialEventIds ?? [],
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
        },
      );

      nextSeason = noteCoachVariation(state.season, nextSeason, activeTactic);

      nextSeason = syncCupAfterRound({
        season: nextSeason,
        formation: state.formation,
        tactic: nextSeason.defaultTactic,
        managerTraitId: state.manager.traitId,
        starters: filledStarters,
        bench: filledBench,
        autoResolveUserMatches: false,
        rawStarters: state.starters,
        rawBench: state.bench,
        teamName: state.userClub.name,
        managerName: state.manager.name,
        allowEventTrigger: false,
        isStoryMode: Boolean(state.storyMode),
        dynasty: state.dynasty,
        playerTactics: state.playerTactics,
        teamStyle: state.teamStyle,
      });

      const trigger = checkTransferWindowTrigger(
        nextSeason.currentRound,
        nextSeason.transferWindows,
        nextSeason.transferMarket.completedWindows,
      );

      if (trigger) {
        nextSeason = openTransferAndMidSeasonCoach({
          season: nextSeason,
          formation: state.formation,
          starters: state.starters,
          bench: state.bench,
          windowIndex: trigger.windowIndex,
          triggerRound: trigger.triggerRound,
          userRank: getUserRank(nextSeason.standings, USER_CLUB_ID),
          allowedLeagueIds: state.draftLeaguePool,
          storyMode: state.storyMode,
        });
      }

      return finalizeSeasonIfEnded({
        ...state,
        season: nextSeason,
      });
    }

    case 'SIMULATE_ONE_FAST_ROUND': {
      if (state.phase !== 'season' || !state.season) return state;
      if (
        state.season.transferMarket.isOpen ||
        state.season.liveHalftime ||
        Boolean(state.season.staffCoach?.pendingSelection) ||
        (state.season.pendingInjuryAlerts?.length ?? 0) > 0 ||
        (state.season.pendingAwakeningAlerts?.length ?? 0) > 0 ||
        (state.season.pendingPremonitionAlerts?.length ?? 0) > 0 ||
        Boolean(state.season.tacticalAdaptation?.pendingAlert) ||
        Boolean(state.season.managerEvents?.activeEvent) ||
        Boolean(state.season.managerEvents?.lastResolution)
      ) {
        return state;
      }
      if (state.season.currentRound >= state.season.totalRounds) {
        return finalizeSeasonIfEnded(state);
      }

      const stopAtCup = Boolean(action.payload.stopAtCup);
      const stopAtSpotlight = Boolean(action.payload.stopAtSpotlight);
      if (
        stopAtSpotlight &&
        shouldBlockSkipForSpotlight(
          evaluateNextUpcomingSpotlightForState({
            phase: state.phase,
            season: state.season,
            dynasty: state.dynasty,
            starters: state.starters,
            bench: state.bench,
            isStoryMode: Boolean(state.storyMode),
          }),
          { isStoryMode: Boolean(state.storyMode) },
        )
      ) {
        return state;
      }

      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);

      // If stopAtCup is enabled and the user has a pending cup match, pause here!
      if (
        stopAtCup &&
        state.season.cup?.pendingStage &&
        findUserCupMatch(state.season.cup, state.season.cup.pendingStage)
      ) {
        return state;
      }

      // v12.63.0: next-match tactic first, else the assistant's auto-variation of the default
      const skipTactic = resolveSkipMatchTactic(
        state.season,
        state.formation,
        state.manager.traitId,
      );

      // Resolve any pending cup stage first so cup stays strictly synchronized with league
      let workingSeason = state.season;
      if (workingSeason.cup?.pendingStage) {
        workingSeason = syncCupAfterRound({
          season: workingSeason,
          formation: state.formation,
          tactic: skipTactic,
          managerTraitId: state.manager.traitId,
          starters: filledStarters,
          bench: filledBench,
          autoResolveUserMatches: !stopAtCup,
          stopBeforeSpotlight: stopAtSpotlight,
          rawStarters: state.starters,
          rawBench: state.bench,
          teamName: state.userClub.name,
          managerName: state.manager.name,
          allowEventTrigger: false,
          isStoryMode: Boolean(state.storyMode),
          dynasty: state.dynasty,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
        });
      }

      let nextSeason = simulateFullSingleRound(
        workingSeason,
        state.formation,
        skipTactic,
        state.manager.traitId,
        filledStarters,
        filledBench,
        {
          rawStarters: state.starters,
          rawBench: state.bench,
          teamName: state.userClub.name,
          managerName: state.manager.name,
          allowEventTrigger: false,
          isStoryMode: Boolean(state.storyMode),
          dynasty: state.dynasty,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
        },
      );

      nextSeason = { ...nextSeason, nextMatchTactic: null };
      nextSeason = syncCupAfterRound({
        season: nextSeason,
        formation: state.formation,
        tactic: skipTactic,
        managerTraitId: state.manager.traitId,
        starters: filledStarters,
        bench: filledBench,
        autoResolveUserMatches: !stopAtCup,
        stopBeforeSpotlight: stopAtSpotlight,
        rawStarters: state.starters,
        rawBench: state.bench,
        teamName: state.userClub.name,
        managerName: state.manager.name,
        allowEventTrigger: false,
        isStoryMode: Boolean(state.storyMode),
        dynasty: state.dynasty,
        playerTactics: state.playerTactics,
        teamStyle: state.teamStyle,
      });

      nextSeason = noteCoachVariation(state.season, nextSeason, skipTactic);

      const trigger = checkTransferWindowTrigger(
        nextSeason.currentRound,
        nextSeason.transferWindows,
        nextSeason.transferMarket.completedWindows,
      );

      if (trigger) {
        if (action.payload.stopAtTransfer) {
          nextSeason = openTransferAndMidSeasonCoach({
            season: nextSeason,
            formation: state.formation,
            starters: state.starters,
            bench: state.bench,
            windowIndex: trigger.windowIndex,
            triggerRound: trigger.triggerRound,
            userRank: getUserRank(nextSeason.standings, USER_CLUB_ID),
            allowedLeagueIds: state.draftLeaguePool,
            storyMode: state.storyMode,
          });
        } else {
          // Skipping to season end: mark passed windows as completed without opening modal
          nextSeason = {
            ...nextSeason,
            transferMarket: createClosedTransferState(
              Array.from(
                new Set([
                  ...nextSeason.transferMarket.completedWindows,
                  trigger.windowIndex,
                ]),
              ),
              nextSeason.transferMarket.history,
              nextSeason.transferMarket.tradeHistory ?? [],
            ),
          };
        }
      }

      // If stopAtCup triggered a user cup match right on the final round, let the user decide before ending the season!
      if (
        stopAtCup &&
        nextSeason.cup?.pendingStage &&
        findUserCupMatch(nextSeason.cup, nextSeason.cup.pendingStage)
      ) {
        return {
          ...state,
          season: nextSeason,
        };
      }

      return finalizeSeasonIfEnded({
        ...state,
        season: nextSeason,
      });
    }

    case 'SIMULATE_TO_NEXT_TRANSFER': {
      if (state.phase !== 'season' || !state.season) return state;
      if (
        state.season.transferMarket.isOpen ||
        state.season.liveHalftime ||
        Boolean(state.season.staffCoach?.pendingSelection) ||
        (state.season.pendingAwakeningAlerts?.length ?? 0) > 0 ||
        (state.season.pendingPremonitionAlerts?.length ?? 0) > 0 ||
        Boolean(state.season.managerEvents?.activeEvent) ||
        Boolean(state.season.managerEvents?.lastResolution)
      ) {
        return state;
      }

      const stopAtSpotlight = Boolean(action.payload?.stopAtSpotlight);
      const isStoryMode = Boolean(state.storyMode);
      let workingStartersSlots = state.starters;
      let workingBenchSlots = state.bench;
      let currentSeason = state.season;

      if (currentSeason.cup?.pendingStage) {
        if (
          stopAtSpotlight &&
          shouldBlockSkipForSpotlight(
            evaluateNextUpcomingSpotlightForState({
              phase: state.phase,
              season: currentSeason,
              dynasty: state.dynasty,
              starters: workingStartersSlots,
              bench: workingBenchSlots,
              isStoryMode,
            }),
            { isStoryMode },
          )
        ) {
          return state;
        }
        currentSeason = syncCupAfterRound({
          season: currentSeason,
          formation: state.formation,
          tactic: resolveSkipMatchTactic(currentSeason, state.formation, state.manager.traitId),
          managerTraitId: state.manager.traitId,
          starters: workingStartersSlots.filter((p): p is Player => p !== null),
          bench: workingBenchSlots.filter((p): p is Player => p !== null),
          autoResolveUserMatches: true,
          stopBeforeSpotlight: stopAtSpotlight,
          isStoryMode,
          dynasty: state.dynasty,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
        });
        workingStartersSlots = applyAwakenedPlayersToSlots(
          workingStartersSlots,
          currentSeason.awakenedPlayers,
        );
        workingBenchSlots = applyAwakenedPlayersToSlots(
          workingBenchSlots,
          currentSeason.awakenedPlayers,
        );
        if (
          (currentSeason.pendingAwakeningAlerts?.length ?? 0) > 0 ||
          (currentSeason.pendingPremonitionAlerts?.length ?? 0) > 0 ||
          (stopAtSpotlight && Boolean(currentSeason.cup?.pendingStage))
        ) {
          return finalizeSeasonIfEnded({
            ...state,
            starters: workingStartersSlots,
            bench: workingBenchSlots,
            season: currentSeason,
          });
        }
      }

      while (currentSeason.currentRound < currentSeason.totalRounds) {
        if (
          stopAtSpotlight &&
          shouldBlockSkipForSpotlight(
            evaluateNextUpcomingSpotlightForState({
              phase: state.phase,
              season: currentSeason,
              dynasty: state.dynasty,
              starters: workingStartersSlots,
              bench: workingBenchSlots,
              isStoryMode,
            }),
            { isStoryMode },
          )
        ) {
          break;
        }

        const loopStarters = workingStartersSlots.filter(
          (p): p is Player => p !== null,
        );
        const loopBench = workingBenchSlots.filter(
          (p): p is Player => p !== null,
        );
        const loopTactic = resolveSkipMatchTactic(
          currentSeason,
          state.formation,
          state.manager.traitId,
        );
        currentSeason = simulateFullSingleRound(
          currentSeason,
          state.formation,
          loopTactic,
          state.manager.traitId,
          loopStarters,
          loopBench,
          {
            isStoryMode,
            dynasty: state.dynasty,
            playerTactics: state.playerTactics,
            teamStyle: state.teamStyle,
          },
        );
        currentSeason = { ...currentSeason, nextMatchTactic: null };
        workingStartersSlots = applyAwakenedPlayersToSlots(
          workingStartersSlots,
          currentSeason.awakenedPlayers,
        );
        workingBenchSlots = applyAwakenedPlayersToSlots(
          workingBenchSlots,
          currentSeason.awakenedPlayers,
        );

        currentSeason = syncCupAfterRound({
          season: currentSeason,
          formation: state.formation,
          tactic: resolveSkipMatchTactic(currentSeason, state.formation, state.manager.traitId),
          managerTraitId: state.manager.traitId,
          starters: workingStartersSlots.filter((p): p is Player => p !== null),
          bench: workingBenchSlots.filter((p): p is Player => p !== null),
          autoResolveUserMatches: true,
          stopBeforeSpotlight: stopAtSpotlight,
          isStoryMode,
          dynasty: state.dynasty,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
        });
        workingStartersSlots = applyAwakenedPlayersToSlots(
          workingStartersSlots,
          currentSeason.awakenedPlayers,
        );
        workingBenchSlots = applyAwakenedPlayersToSlots(
          workingBenchSlots,
          currentSeason.awakenedPlayers,
        );

        const stepOdds = appendSeasonOddsSnapshots({
          season: currentSeason,
          userStarters: workingStartersSlots,
          userBench: workingBenchSlots,
        });
        currentSeason = {
          ...currentSeason,
          titleOddsHistory: stepOdds.titleOddsHistory,
          mvpOddsHistory: stepOdds.mvpOddsHistory,
        };

        const trigger = checkTransferWindowTrigger(
          currentSeason.currentRound,
          currentSeason.transferWindows,
          currentSeason.transferMarket.completedWindows,
        );

        if (trigger) {
          currentSeason = openTransferAndMidSeasonCoach({
            season: currentSeason,
            formation: state.formation,
            starters: workingStartersSlots,
            bench: workingBenchSlots,
            windowIndex: trigger.windowIndex,
            triggerRound: trigger.triggerRound,
            userRank: getUserRank(currentSeason.standings, USER_CLUB_ID),
            allowedLeagueIds: state.draftLeaguePool,
            storyMode: state.storyMode,
          });
          break;
        }

        if (
          (currentSeason.pendingAwakeningAlerts?.length ?? 0) > 0 ||
          (currentSeason.pendingPremonitionAlerts?.length ?? 0) > 0
        ) {
          break;
        }

        if (stopAtSpotlight && currentSeason.cup?.pendingStage) {
          break;
        }
      }

      if (stopAtSpotlight && currentSeason.cup?.pendingStage) {
        return {
          ...state,
          starters: workingStartersSlots,
          bench: workingBenchSlots,
          season: currentSeason,
        };
      }

      return finalizeSeasonIfEnded({
        ...state,
        starters: workingStartersSlots,
        bench: workingBenchSlots,
        season: currentSeason,
      });
    }

    case 'SKIP_TO_SEASON_END': {
      if (state.phase !== 'season' || !state.season) return state;
      if (
        Boolean(state.season.managerEvents?.activeEvent) ||
        Boolean(state.season.managerEvents?.lastResolution)
      ) {
        return state;
      }

      const stopAtSpotlight = Boolean(action.payload?.stopAtSpotlight);
      const isStoryMode = Boolean(state.storyMode);
      let workingStartersSlots = state.season.liveHalftime?.preMatchStarters ?? state.starters;
      let workingBenchSlots = state.season.liveHalftime?.preMatchBench ?? state.bench;
      let currentSeason: SeasonState = {
        ...state.season,
        liveHalftime: null,
        transferMarket: stopAtSpotlight
          ? state.season.transferMarket
          : createClosedTransferState(
              [1, 2, 3],
              state.season.transferMarket.history,
              state.season.transferMarket.tradeHistory ?? [],
            ),
      };

      if (currentSeason.cup?.pendingStage) {
        if (
          stopAtSpotlight &&
          shouldBlockSkipForSpotlight(
            evaluateNextUpcomingSpotlightForState({
              phase: state.phase,
              season: currentSeason,
              dynasty: state.dynasty,
              starters: workingStartersSlots,
              bench: workingBenchSlots,
              isStoryMode,
            }),
            { isStoryMode },
          )
        ) {
          return state;
        }
        currentSeason = syncCupAfterRound({
          season: currentSeason,
          formation: state.formation,
          tactic: resolveSkipMatchTactic(currentSeason, state.formation, state.manager.traitId),
          managerTraitId: state.manager.traitId,
          starters: workingStartersSlots.filter((p): p is Player => p !== null),
          bench: workingBenchSlots.filter((p): p is Player => p !== null),
          autoResolveUserMatches: true,
          stopBeforeSpotlight: stopAtSpotlight,
          isStoryMode,
          dynasty: state.dynasty,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
        });
        workingStartersSlots = applyAwakenedPlayersToSlots(
          workingStartersSlots,
          currentSeason.awakenedPlayers,
        );
        workingBenchSlots = applyAwakenedPlayersToSlots(
          workingBenchSlots,
          currentSeason.awakenedPlayers,
        );
        if (stopAtSpotlight && currentSeason.cup?.pendingStage) {
          return {
            ...state,
            starters: workingStartersSlots,
            bench: workingBenchSlots,
            season: currentSeason,
          };
        }
      }

      while (currentSeason.currentRound < currentSeason.totalRounds) {
        if (
          stopAtSpotlight &&
          shouldBlockSkipForSpotlight(
            evaluateNextUpcomingSpotlightForState({
              phase: state.phase,
              season: currentSeason,
              dynasty: state.dynasty,
              starters: workingStartersSlots,
              bench: workingBenchSlots,
              isStoryMode,
            }),
            { isStoryMode },
          )
        ) {
          break;
        }
        const loopTactic = resolveSkipMatchTactic(
          currentSeason,
          state.formation,
          state.manager.traitId,
        );
        currentSeason = simulateFullSingleRound(
          currentSeason,
          state.formation,
          loopTactic,
          state.manager.traitId,
          workingStartersSlots.filter((p): p is Player => p !== null),
          workingBenchSlots.filter((p): p is Player => p !== null),
          {
            isStoryMode,
            dynasty: state.dynasty,
            playerTactics: state.playerTactics,
            teamStyle: state.teamStyle,
          },
        );
        currentSeason = { ...currentSeason, nextMatchTactic: null };
        workingStartersSlots = applyAwakenedPlayersToSlots(
          workingStartersSlots,
          currentSeason.awakenedPlayers,
        );
        workingBenchSlots = applyAwakenedPlayersToSlots(
          workingBenchSlots,
          currentSeason.awakenedPlayers,
        );
        currentSeason = syncCupAfterRound({
          season: currentSeason,
          formation: state.formation,
          tactic: resolveSkipMatchTactic(currentSeason, state.formation, state.manager.traitId),
          managerTraitId: state.manager.traitId,
          starters: workingStartersSlots.filter((p): p is Player => p !== null),
          bench: workingBenchSlots.filter((p): p is Player => p !== null),
          autoResolveUserMatches: true,
          stopBeforeSpotlight: stopAtSpotlight,
          isStoryMode,
          dynasty: state.dynasty,
          playerTactics: state.playerTactics,
          teamStyle: state.teamStyle,
        });
        workingStartersSlots = applyAwakenedPlayersToSlots(
          workingStartersSlots,
          currentSeason.awakenedPlayers,
        );
        workingBenchSlots = applyAwakenedPlayersToSlots(
          workingBenchSlots,
          currentSeason.awakenedPlayers,
        );

        const stepOdds = appendSeasonOddsSnapshots({
          season: currentSeason,
          userStarters: workingStartersSlots,
          userBench: workingBenchSlots,
        });
        currentSeason = {
          ...currentSeason,
          titleOddsHistory: stepOdds.titleOddsHistory,
          mvpOddsHistory: stepOdds.mvpOddsHistory,
        };

        if (stopAtSpotlight) {
          const passedTrigger = checkTransferWindowTrigger(
            currentSeason.currentRound,
            currentSeason.transferWindows,
            currentSeason.transferMarket.completedWindows,
          );
          if (passedTrigger) {
            currentSeason = {
              ...currentSeason,
              transferMarket: createClosedTransferState(
                Array.from(
                  new Set([
                    ...currentSeason.transferMarket.completedWindows,
                    passedTrigger.windowIndex,
                  ]),
                ),
                currentSeason.transferMarket.history,
                currentSeason.transferMarket.tradeHistory ?? [],
              ),
            };
          }
          if (currentSeason.cup?.pendingStage) {
            break;
          }
        }
      }

      if (stopAtSpotlight && currentSeason.cup?.pendingStage) {
        return {
          ...state,
          starters: workingStartersSlots,
          bench: workingBenchSlots,
          season: currentSeason,
        };
      }

      return finalizeSeasonIfEnded({
        ...state,
        starters: workingStartersSlots,
        bench: workingBenchSlots,
        season: currentSeason,
      });
    }

    case 'TRANSFER_SPIN_CLUBS': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.ffpEmbargoActive || tm.hasSpunClubs) return state;

      const ownedIds = getAllSquadIds(state.starters, state.bench);
      const userRank = getUserRank(state.season.standings, USER_CLUB_ID);

      const rolledClubs = spinTransferClubs({
        currentRound: state.season.currentRound,
        totalRounds: state.season.totalRounds,
        windowIndex: tm.windowIndex,
        userLeagueId: state.season.leagueId,
        userRank,
        standings: state.season.standings,
        otherLeagues: state.season.otherLeagues,
        allPlayerStats: state.season.allPlayerStats,
        aiRosters: state.season.aiRosters,
        ownedIds,
        departedPlayerIds: state.season.departedPlayerIds ?? [],
        legendBonusActive: state.storyMode ? false : tm.legendBonusActive,
        championBonusActive: Boolean(tm.championBonusActive),
        allowedLeagueIds: state.draftLeaguePool,
        ...(state.storyMode
          ? { storyTransferPool: state.storyMode.transferPoolClubs }
          : {}),
      });

      return {
        ...state,
        season: {
          ...state.season,
          transferMarket: {
            ...tm,
            hasSpunClubs: true,
            rolledClubs,
            lastOfferResult: null,
          },
        },
      };
    }

    case 'TRANSFER_SUBMIT_OFFER': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.ffpEmbargoActive || !tm.hasSpunClubs || tm.attemptsRemaining <= 0) {
        return state;
      }

      const { target, outSlot, cashOfferM = 0 } = action.payload;
      // Only block players already signed in this window; failed targets can be retried!
      if (tm.signedPlayerIds.includes(target.player.id)) return state;

      const outPlayer =
        outSlot.area === 'starter'
          ? state.starters[outSlot.index]
          : state.bench[outSlot.index];
      if (!outPlayer) return state;

      // v10.3.0: Core Ace NFS lock guard
      if (target.isCoreAceNfs) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastOfferResult: {
                success: false,
                targetPlayer: target.player,
                outPlayer,
                probability: 0,
                marketValueM: target.marketValueM,
                message:
                  target.nfsReason ??
                  `${josa(target.clubName, '이/가')} ${josa(target.player.name, '을/를')} 내놓지 않습니다.`,
              },
            },
          },
        };
      }

      const availableCashM = state.season.budgetState?.transferCashM ?? 0;
      const safeCashOfferM = Math.max(
        0,
        Math.min(Math.round(cashOfferM), availableCashM),
      );
      const cashChanceBonus = computeCashLegendChanceBonus(safeCashOfferM);
      const effectiveSuccessChance = Math.min(
        95,
        Math.max(5, Math.round(target.successChance + cashChanceBonus)),
      );

      const roll = Math.random() * 100;
      const success = roll < effectiveSuccessChance;
      const nextAttempts = Math.max(0, tm.attemptsRemaining - 1);
      const nextAttempted = [...tm.attemptedPlayerIds, target.player.id];

      if (!success) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              attemptsRemaining: nextAttempts,
              attemptedPlayerIds: nextAttempted,
              lastOfferResult: {
                success: false,
                targetPlayer: target.player,
                outPlayer,
                probability: effectiveSuccessChance,
                marketValueM: target.marketValueM,
                message: `${target.clubName} 측이 ${target.player.name} (€${target.marketValueM}M) 영입 제안을 거절했습니다. (성공률 ${effectiveSuccessChance}%${nextAttempts > 0 ? ' · 남은 기회로 재도전 가능' : ''})`,
              },
            },
          },
        };
      }

      // Negotiation Succeeded! Enforce global 1-instance uniqueness + stat continuity
      const incomingPlayer = target.player;
      const nextStarters = [...state.starters];
      const nextBench = [...state.bench];

      if (outSlot.area === 'starter') nextStarters[outSlot.index] = incomingPlayer;
      else nextBench[outSlot.index] = incomingPlayer;

      const nextFilledStarters = nextStarters.filter(
        (p): p is Player => p !== null,
      );
      const nextFilledBench = nextBench.filter((p): p is Player => p !== null);

      const nextDepartedPlayerIds = Array.from(
        new Set([
          ...(state.season.departedPlayerIds ?? []),
          incomingPlayer.id,
          outPlayer.id,
        ]),
      );
      const globalExcludeIds = new Set<string>([
        ...nextFilledStarters.map((p) => p.id),
        ...nextFilledBench.map((p) => p.id),
        ...nextDepartedPlayerIds,
      ]);

      // Remove incomingPlayer from original AI club roster in league & backfill cleanly
      const nextAiRosters: Record<string, Player[]> = { ...state.season.aiRosters };
      let originClubId = '';
      let swappedToOriginClub: Club | null = null;
      const clubById = new Map(state.season.clubs.map((c) => [c.id, c]));

      for (const [cid, roster] of Object.entries(nextAiRosters)) {
        const idx = roster.findIndex((p) => p.id === incomingPlayer.id);
        if (idx === -1) continue;
        originClubId = cid;
        const originClub = clubById.get(cid);
        if (originClub) {
          const replacement = pickReplacementForAiClub({
            club: originClub,
            leagueId: state.season.leagueId,
            departedPlayer: incomingPlayer,
            currentRoster: roster,
            excludeIds: globalExcludeIds,
            swapOutPlayer: outPlayer,
            round: state.season.currentRound,
            strictRosterOnly: Boolean(state.storyMode),
          });
          const updatedRoster = [...roster];
          updatedRoster[idx] = replacement;
          nextAiRosters[cid] = updatedRoster;
          if (replacement.id === outPlayer.id) {
            swappedToOriginClub = originClub;
          }
        }
      }

      if (!originClubId) {
        const byName = state.season.clubs.find((c) => c.name === target.clubName);
        originClubId = byName?.id ?? (target.isLegendFa ? 'LEGEND_FA' : `ext-${target.clubShortName}`);
      }

      const transferComp: 'league' | 'ucl' = tm.isUclSpecial ? 'ucl' : 'league';
      const incomingTransferRecord: PlayerTransferRecord = {
        fromClubId: originClubId,
        fromClubName: target.clubName,
        toClubId: USER_CLUB_ID,
        toClubName: state.userClub.name,
        round: state.season.currentRound,
        competition: transferComp,
      };

      const isUclWindow = transferComp === 'ucl';
      const leagueRegForTransfer: ('league' | 'cup' | 'ucl')[] = isUclWindow
        ? []
        : ['league'];
      const cupRegForTransfer: ('league' | 'cup' | 'ucl')[] =
        !isUclWindow && state.season.cup && !state.season.cup.completed
          ? ['cup']
          : [];
      const uclRegForTransfer: ('league' | 'cup' | 'ucl')[] = state.season.ucl
        ? ['ucl']
        : [];

      const userClubMeta = {
        id: USER_CLUB_ID,
        name: state.userClub.name,
        shortName: state.userClub.shortName,
        primaryColor: state.userClub.primaryColor,
        secondaryColor: state.userClub.secondaryColor,
      };

      // Extract prior stats from otherLeagues if target came from a foreign league
      let foreignPriorStats: PlayerSeasonStats | null = null;
      if (state.season.otherLeagues) {
        for (const ol of Object.values(state.season.otherLeagues)) {
          const hit =
            ol?.playerStats?.[incomingPlayer.id] ??
            ol?.playerStats?.[`user::${incomingPlayer.id}`];
          if (hit) {
            foreignPriorStats = hit;
            break;
          }
        }
      }

      let nextStats = applyPlayerTransferToStatsEntry({
        sourceMap: state.season.allPlayerStats,
        player: incomingPlayer,
        toClub: userClubMeta,
        isToUser: true,
        record: incomingTransferRecord,
        mapCompetition: 'league',
        registerCompetitions: leagueRegForTransfer,
        seedFromStats: foreignPriorStats,
      });
      let nextCupStats = applyPlayerTransferToStatsEntry({
        sourceMap: state.season.cupPlayerStats,
        player: incomingPlayer,
        toClub: userClubMeta,
        isToUser: true,
        record: incomingTransferRecord,
        mapCompetition: 'cup',
        registerCompetitions: cupRegForTransfer,
      });
      let nextUclStats = state.season.ucl
        ? applyPlayerTransferToStatsEntry({
            sourceMap: state.season.uclPlayerStats,
            player: incomingPlayer,
            toClub: userClubMeta,
            isToUser: true,
            record: incomingTransferRecord,
            mapCompetition: 'ucl',
            registerCompetitions: uclRegForTransfer,
          })
        : { ...state.season.uclPlayerStats };

      if (swappedToOriginClub) {
        const swapRecord: PlayerTransferRecord = {
          fromClubId: USER_CLUB_ID,
          fromClubName: state.userClub.name,
          toClubId: swappedToOriginClub.id,
          toClubName: swappedToOriginClub.name,
          round: state.season.currentRound,
          competition: transferComp,
        };
        nextStats = applyPlayerTransferToStatsEntry({
          sourceMap: nextStats,
          player: outPlayer,
          toClub: swappedToOriginClub,
          isToUser: false,
          record: swapRecord,
          mapCompetition: 'league',
          registerCompetitions: leagueRegForTransfer,
        });
        nextCupStats = applyPlayerTransferToStatsEntry({
          sourceMap: nextCupStats,
          player: outPlayer,
          toClub: swappedToOriginClub,
          isToUser: false,
          record: swapRecord,
          mapCompetition: 'cup',
          registerCompetitions: cupRegForTransfer,
        });
      }

      // v10.3.0: Assign adaptation period to newly arrived player & prune departed player
      const nextPlayerAdaptationMatches: Record<string, number> = {
        ...state.season.playerAdaptationMatches,
      };
      delete nextPlayerAdaptationMatches[outPlayer.id];
      nextPlayerAdaptationMatches[incomingPlayer.id] = isUclWindow
        ? UCL_TRANSFER_ADAPTATION_MATCHES
        : REGULAR_TRANSFER_ADAPTATION_MATCHES;

      const nextFocusedIds = (
        state.season.focusedDevelopmentPlayerIds ?? []
      ).filter((id) => id !== outPlayer.id);
      const nextPremonitions: Record<string, AwakeningPremonitionRecord> = {
        ...state.season.awakeningPremonitions,
      };
      delete nextPremonitions[outPlayer.id];
      const nextAwakeningProgress: Record<string, number> = {
        ...state.season.awakeningProgressByPlayerId,
      };
      delete nextAwakeningProgress[outPlayer.id];

      // If UCL is active (e.g. UCL Special Transfer Window), sync UCL clubs & AI rosters immediately!
      let nextUcl = state.season.ucl;
      if (nextUcl) {
        const nextUclAiRosters: Record<string, Player[]> = {
          ...nextUcl.aiRosters,
          [USER_CLUB_ID]: nextFilledStarters.slice(0, 11),
        };
        const uclClubById = new Map(nextUcl.clubs.map((c) => [c.id, c]));
        for (const [cid, roster] of Object.entries(nextUclAiRosters)) {
          if (cid === USER_CLUB_ID) continue;
          const idx = roster.findIndex((p) => p.id === incomingPlayer.id);
          if (idx === -1) continue;
          const uclOriginClub = uclClubById.get(cid);
          if (uclOriginClub) {
            const entryLeague =
              nextUcl.teams.find((t) => t.club.id === cid)?.originLeagueId ??
              'epl';
            const replacement = pickReplacementForAiClub({
              club: uclOriginClub,
              leagueId: entryLeague === 'other' ? 'epl' : entryLeague,
              departedPlayer: incomingPlayer,
              currentRoster: roster,
              excludeIds: globalExcludeIds,
              swapOutPlayer: outPlayer,
              round: state.season.currentRound,
              strictRosterOnly: Boolean(state.storyMode),
            });
            const updatedRoster = [...roster];
            updatedRoster[idx] = replacement;
            nextUclAiRosters[cid] = updatedRoster;
            if (replacement.id === outPlayer.id) {
              nextUclStats = applyPlayerTransferToStatsEntry({
                sourceMap: nextUclStats,
                player: outPlayer,
                toClub: uclOriginClub,
                isToUser: false,
                record: {
                  fromClubId: USER_CLUB_ID,
                  fromClubName: state.userClub.name,
                  toClubId: uclOriginClub.id,
                  toClubName: uclOriginClub.name,
                  round: state.season.currentRound,
                  competition: 'ucl',
                },
                mapCompetition: 'ucl',
                registerCompetitions: ['ucl'],
              });
            }
          }
        }

        const { ratings: ratingsAfter } = computeUserChemAndRatings({
          userClubName: state.userClub.name,
          formation: state.formation,
          starters: nextFilledStarters,
          tactic: state.season.defaultTactic,
          managerTraitId: state.manager.traitId,
          season: {
            ...state.season,
            playerAdaptationMatches: nextPlayerAdaptationMatches,
          },
        });
        nextUcl = {
          ...nextUcl,
          aiRosters: nextUclAiRosters,
          clubs: nextUcl.clubs.map((c) =>
            c.id === USER_CLUB_ID
              ? {
                  ...c,
                  formation: state.formation,
                  defaultTactic: state.season!.defaultTactic,
                  att: ratingsAfter.att,
                  mid: ratingsAfter.mid,
                  def: ratingsAfter.def,
                }
              : c,
          ),
        };
      }

      const nextBudgetState =
        safeCashOfferM > 0 && state.season.budgetState
          ? deductTransferCash(state.season.budgetState, safeCashOfferM)
          : state.season.budgetState;
      const cashNote = safeCashOfferM > 0 ? ` · 보너스 €${safeCashOfferM}M 지급` : '';

      const nextHistory = [
        ...tm.history,
        {
          windowIndex: tm.windowIndex,
          round: state.season.currentRound,
          outPlayer,
          inPlayer: incomingPlayer,
          marketValueM: target.marketValueM,
          successChance: effectiveSuccessChance,
        },
      ];

      const prevTrackers =
        state.season.achievementTrackers ?? createInitialTrackers();
      const nextTrackers: SeasonAchievementTrackers = {
        ...prevTrackers,
        signedUnder20PctSuccess:
          prevTrackers.signedUnder20PctSuccess || effectiveSuccessChance <= 20,
      };

      const nextOtherLeagues = syncTransferToOtherLeagues({
        otherLeagues: state.season.otherLeagues,
        signedPlayerId: incomingPlayer.id,
        excludeIds: globalExcludeIds,
      });

      const swapSuffix = swappedToOriginClub
        ? ` (${outPlayer.name} ↔ ${swappedToOriginClub.name} 스왑)`
        : ` (${outPlayer.name} 방출)`;

      return {
        ...state,
        starters: nextStarters,
        bench: nextBench,
        season: {
          ...state.season,
          ...(nextBudgetState ? { budgetState: nextBudgetState } : {}),
          aiRosters: nextAiRosters,
          otherLeagues: nextOtherLeagues,
          departedPlayerIds: nextDepartedPlayerIds,
          allPlayerStats: nextStats,
          cupPlayerStats: nextCupStats,
          ucl: nextUcl,
          uclPlayerStats: nextUclStats,
          focusedDevelopmentPlayerIds: nextFocusedIds,
          awakeningPremonitions: nextPremonitions,
          awakeningProgressByPlayerId: nextAwakeningProgress,
          playerAdaptationMatches: nextPlayerAdaptationMatches,
          achievementTrackers: nextTrackers,
          transferMarket: {
            ...tm,
            attemptsRemaining: nextAttempts,
            attemptedPlayerIds: nextAttempted,
            signedPlayerIds: [...tm.signedPlayerIds, incomingPlayer.id],
            history: nextHistory,
            lastOfferResult: {
              success: true,
              targetPlayer: incomingPlayer,
              outPlayer,
              probability: effectiveSuccessChance,
              marketValueM: target.marketValueM,
              message: `오피셜! ${incomingPlayer.name} (OVR ${incomingPlayer.ovr} · €${target.marketValueM}M) 영입 완료!${cashNote}${swapSuffix}`,
            },
          },
        },
      };
    }

    case 'TRADE_SUBMIT_PACKAGE': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.ffpEmbargoActive || tm.attemptsRemaining <= 0) return state;

      const {
        partnerClub,
        partnerLeagueId,
        partnerClubRank,
        partnerLeagueSize,
        userSentSlots,
        aiTargetPlayers,
        aiFillerPlayers: passedFillers,
        cashOfferM = 0,
        overrideRoll,
      } = action.payload;

      const availableCashM = state.season.budgetState?.transferCashM ?? 0;
      const safeCashOfferM = Math.max(
        0,
        Math.min(Math.round(cashOfferM), availableCashM),
      );

      if (userSentSlots.length === 0 || aiTargetPlayers.length === 0) return state;
      // Prevent targeting players already signed in this window
      if (aiTargetPlayers.some((p) => tm.signedPlayerIds.includes(p.id))) {
        return state;
      }

      const userSentPlayers: Player[] = [];
      for (const slot of userSentSlots) {
        const p =
          slot.area === 'starter'
            ? state.starters[slot.index]
            : state.bench[slot.index];
        if (!p) return state;
        userSentPlayers.push(p);
      }

      const userSquad = [
        ...state.starters.filter((p): p is Player => p !== null),
        ...state.bench.filter((p): p is Player => p !== null),
      ];
      const ownedIds = new Set(userSquad.map((p) => p.id));
      const globalExcludeIds = new Set<string>([
        ...ownedIds,
        ...(state.season.departedPlayerIds ?? []),
      ]);
      const storyPartnerRoster = state.storyMode?.transferPoolClubs.find(
        (c) => c.club.id === partnerClub.id,
      )?.roster;
      const liveAiRoster =
        partnerLeagueId === state.season.leagueId
          ? state.season.aiRosters[partnerClub.id] ?? storyPartnerRoster ?? []
          : storyPartnerRoster ??
            state.season.otherLeagues?.[partnerLeagueId]?.aiRosters?.[
              partnerClub.id
            ] ??
            [];
      const partnerSquad16 = buildAiClubSquad16({
        club: partnerClub,
        leagueId: partnerLeagueId,
        liveAiRoster,
        ownedIds,
        excludeIds: globalExcludeIds,
        strictRosterOnly: Boolean(state.storyMode),
      }).all16;
      const aiNeeds = analyzeClubPositionNeeds(partnerSquad16);

      const shockBargainIds = new Set<string>();
      for (const p of partnerSquad16) {
        const sb = evaluateShockBargainStatus({
          player: p,
          clubId: partnerClub.id,
          windowIndex: tm.windowIndex,
          currentRound: state.season.currentRound,
        });
        if (sb.isShockBargain) {
          shockBargainIds.add(p.id);
          break;
        }
      }

      // Option 3: Auto-match rotation fillers when user sends more players than AI targets (2:1 / 3:1)
      const neededFillers = Math.max(
        0,
        userSentPlayers.length - aiTargetPlayers.length,
      );
      let resolvedFillers: Player[] = passedFillers ? [...passedFillers] : [];
      if (resolvedFillers.length < neededFillers) {
        const excludeSet = new Set<string>([
          ...userSquad.map((p) => p.id),
          ...resolvedFillers.map((p) => p.id),
        ]);
        const autoFillers = selectAutoFillerPlayers({
          aiRoster: partnerSquad16,
          aiTargetIds: new Set(aiTargetPlayers.map((p) => p.id)),
          userSentPlayers,
          neededCount: neededFillers - resolvedFillers.length,
          club: partnerClub,
          leagueId: partnerLeagueId,
          excludeIds: excludeSet,
        });
        resolvedFillers = [...resolvedFillers, ...autoFillers];
      } else if (resolvedFillers.length > neededFillers) {
        resolvedFillers = resolvedFillers.slice(0, neededFillers);
      }

      const evaluation = evaluateTradePackage({
        userSentPlayers,
        aiTargetPlayers,
        aiFillerPlayers: resolvedFillers,
        aiClub: partnerClub,
        aiRoster: partnerSquad16,
        aiNeeds,
        userSquad,
        userRank: getUserRank(state.season.standings, USER_CLUB_ID),
        userLeagueSize: state.season.standings.length || 20,
        aiClubRank: partnerClubRank,
        aiLeagueSize: partnerLeagueSize,
        allPlayerStats: state.season.allPlayerStats,
        conditionMap: state.season.playerConditions,
        championBonusActive: Boolean(tm.championBonusActive),
        shockBargainIds,
        cashOfferM: safeCashOfferM,
      });

      if (evaluation.blockedReason || userSentPlayers.length !== aiTargetPlayers.length + resolvedFillers.length) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastOfferResult: {
                success: false,
                isTrade: true,
                targetPlayer: aiTargetPlayers[0],
                outPlayer: userSentPlayers[0],
                sentPlayers: userSentPlayers,
                receivedPlayers: [...aiTargetPlayers, ...resolvedFillers],
                probability: 0,
                marketValueM: safeCashOfferM,
                gmReaction: evaluation.gmReaction,
                message:
                  evaluation.blockedReason ??
                  '양 팀 로스터 인원 균형이 맞지 않아 트레이드를 진행할 수 없습니다.',
              },
            },
          },
        };
      }

      const roll = overrideRoll !== undefined ? overrideRoll : Math.random() * 100;
      const accepted = roll < evaluation.acceptanceChance;
      const nextAttempts = Math.max(0, tm.attemptsRemaining - 1);

      if (!accepted) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              attemptsRemaining: nextAttempts,
              attemptedPlayerIds: [
                ...tm.attemptedPlayerIds,
                ...aiTargetPlayers.map((p) => p.id),
              ],
              lastOfferResult: {
                success: false,
                isTrade: true,
                targetPlayer: aiTargetPlayers[0],
                outPlayer: userSentPlayers[0],
                sentPlayers: userSentPlayers,
                receivedPlayers: [...aiTargetPlayers, ...resolvedFillers],
                probability: evaluation.acceptanceChance,
                marketValueM: safeCashOfferM,
                gmReaction: evaluation.gmReaction,
                message: `${partnerClub.name} 측이 트레이드 제안을 거절했습니다. (성사 확률 ${evaluation.acceptanceChance}%${nextAttempts > 0 ? ' · 조건을 보강해 재협상 가능' : ''})`,
              },
            },
          },
        };
      }

      // v11.0.0: AI Big-Club Transfer Hijacking (on 1:1 trades for OVR 84+ or Shock Bargain, non-Story)
      if (
        !state.storyMode &&
        userSentPlayers.length === 1 &&
        aiTargetPlayers.length === 1 &&
        resolvedFillers.length === 0 &&
        overrideRoll === undefined
      ) {
        const primaryTarget = aiTargetPlayers[0];
        const hijack = rollTransferHijackingEvent({
          targetPlayer: primaryTarget,
          sellingClubName: partnerClub.name,
          sellingLeagueId: partnerLeagueId,
          isShockBargain: shockBargainIds.has(primaryTarget.id),
          userSentPlayerIds: [userSentPlayers[0].id],
          originalCashOfferM: safeCashOfferM,
          isOffseasonCashOnly: false,
          isStoryMode: false,
        });
        if (hijack) {
          return {
            ...state,
            season: {
              ...state.season,
              transferMarket: {
                ...tm,
                attemptsRemaining: nextAttempts,
                pendingHijack: hijack,
                lastOfferResult: {
                  success: false,
                  isTrade: true,
                  targetPlayer: primaryTarget,
                  outPlayer: userSentPlayers[0],
                  sentPlayers: userSentPlayers,
                  receivedPlayers: aiTargetPlayers,
                  probability: evaluation.acceptanceChance,
                  marketValueM: safeCashOfferM,
                  gmReaction: evaluation.gmReaction,
                  message: hijack.headline,
                },
              },
            },
          };
        }
      }

      return executeBidirectionalTrade({
        state,
        partnerClub,
        partnerLeagueId,
        userSentSlots,
        aiTargetPlayers,
        aiFillerPlayers: resolvedFillers,
        acceptanceChance: evaluation.acceptanceChance,
        gmReaction: evaluation.gmReaction,
        isIncomingOffer: false,
        nextAttempts,
        cashOfferM: safeCashOfferM,
      });
    }

    case 'TRADE_ACCEPT_INCOMING': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.ffpEmbargoActive || tm.attemptsRemaining <= 0) return state;

      const offer = (tm.incomingOffers ?? []).find(
        (o) => o.id === action.payload.offerId && o.status === 'pending',
      );
      if (!offer) return state;

      // Locate user slots for every requested player
      const userSentSlots: { area: 'starter' | 'bench'; index: number }[] = [];
      for (const reqPlayer of offer.userRequestedPlayers) {
        const sIdx = state.starters.findIndex((p) => p?.id === reqPlayer.id);
        if (sIdx !== -1) {
          userSentSlots.push({ area: 'starter', index: sIdx });
          continue;
        }
        const bIdx = state.bench.findIndex((p) => p?.id === reqPlayer.id);
        if (bIdx !== -1) {
          userSentSlots.push({ area: 'bench', index: bIdx });
        }
      }
      if (userSentSlots.length !== offer.userRequestedPlayers.length) {
        return state;
      }

      // Guard: ensure user still has >= 1 GK after accepting incoming offer
      const reqIds = new Set(offer.userRequestedPlayers.map((p) => p.id));
      const userSquadNow = [
        ...state.starters.filter((p): p is Player => p !== null),
        ...state.bench.filter((p): p is Player => p !== null),
      ];
      const postUserGks =
        userSquadNow.filter((p) => !reqIds.has(p.id) && p.position === 'GK')
          .length +
        offer.aiOffersPlayers.filter((p) => p.position === 'GK').length;
      if (postUserGks < 1) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastOfferResult: {
                success: false,
                isTrade: true,
                targetPlayer: offer.aiOffersPlayers[0],
                outPlayer: offer.userRequestedPlayers[0],
                probability: 0,
                marketValueM: 0,
                message:
                  '골키퍼가 한 명은 남아야 해서 이 제안은 받을 수 없습니다.',
              },
            },
          },
        };
      }

      return executeBidirectionalTrade({
        state,
        partnerClub: offer.club,
        partnerLeagueId: offer.leagueId,
        userSentSlots,
        aiTargetPlayers: offer.aiOffersPlayers,
        aiFillerPlayers: [],
        acceptanceChance: 100,
        gmReaction: `${offer.club.shortName} 단장: "트레이드를 수락해 주셔서 감사합니다! 양 팀 모두에게 최고의 윈-윈 딜이 될 겁니다."`,
        isIncomingOffer: true,
        acceptedIncomingOfferId: offer.id,
        nextAttempts: Math.max(0, tm.attemptsRemaining - 1),
      });
    }

    case 'TRADE_REJECT_INCOMING': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      return {
        ...state,
        season: {
          ...state.season,
          transferMarket: {
            ...tm,
            incomingOffers: (tm.incomingOffers ?? []).map((o) =>
              o.id === action.payload.offerId
                ? { ...o, status: 'rejected' as const }
                : o,
            ),
          },
        },
      };
    }

    case 'CASH_BUY_PLAYER': {
      if (!state.season) return state;
      // v12.61: the fee is re-checked here — no real deal (shock bargain −35%, winter special −30%,
      // depreciation −20%) ever goes below 40% of market value, so an edited payload cannot buy for free.
      const requestedBuyFeeM = Number(action.payload.feeM);
      if (!Number.isFinite(requestedBuyFeeM) || requestedBuyFeeM < 0) return state;
      const buyFeeBelowFloor =
        requestedBuyFeeM <
        Math.floor(computePlayerMarketValueM(action.payload.targetPlayer) * CASH_BUY_MIN_FEE_RATIO);
      const buyFeeFloorMessage = `${action.payload.targetPlayer.name} 영입 제시액이 너무 낮습니다. 시장 가치의 40% 이상을 제시하세요.`;
      if (state.phase === 'offseason' && state.dynasty?.offseason) {
        const off = state.dynasty.offseason;
        // NFS and other locks keep their own message; the fee floor only speaks for open targets.
        if (buyFeeBelowFloor && !isPlayerMarkedNfs(action.payload.targetPlayer.id, off.nfsPlayerIds)) {
          return {
            ...state,
            dynasty: {
              ...state.dynasty,
              offseason: { ...off, summerLastMessage: buyFeeFloorMessage },
            },
          };
        }
        if (buyFeeBelowFloor) {
          const blocked = handleOffseasonDirectCashBuy(state, action.payload);
          // Only accept the helper's answer when it refused the deal (NFS lock message).
          return blocked.season?.budgetState?.transferCashM === state.season.budgetState?.transferCashM &&
            blocked.starters === state.starters &&
            blocked.bench === state.bench
            ? blocked
            : state;
        }
        return handleOffseasonDirectCashBuy(state, action.payload);
      }
      if (!state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.pendingHijack) return state;
      const ffpPolicy = getWinterFfpPolicy(
        state.season.budgetState,
        Boolean(state.storyMode),
      );
      if (!ffpPolicy.cashBuyAllowed) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage:
                'FFP 2단계라 겨울 현금 영입이 막혔습니다. 6개월 임대 1건만 할 수 있습니다.',
            },
          },
        };
      }
      if (tm.attemptsRemaining <= 0) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: `겨울 영입은 ${tm.maxAttempts}건까지입니다. 이번 시장 몫은 다 썼습니다.`,
            },
          },
        };
      }

      const {
        targetPlayer,
        sellingClub,
        sellingLeagueId,
        feeM,
        bargainId,
        isBargainDeal,
        initialMoralePenalty,
        skipHijackCheck,
        acceptedFromCounterOffer,
      } = action.payload;

      // v12.8.0: Engine-level NFS lock (franchise icons cannot be purchased)
      if (isPlayerMarkedNfs(targetPlayer.id, tm.nfsPlayerIds)) {
        const nfsReason =
          tm.nfsReasonByPlayerId?.[targetPlayer.id] ??
          '소속 구단이 내놓지 않는 주전입니다.';
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: `[판매 불가] ${targetPlayer.name}. ${nfsReason}`,
            },
          },
        };
      }

      // v12.8.0: Engine-level failed negotiation lock for current window
      if ((tm.failedNegotiationIds ?? []).includes(targetPlayer.id)) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: `${targetPlayer.name} 협상은 이미 결렬됐습니다. 이번 시장에서는 다시 제안할 수 없습니다.`,
            },
          },
        };
      }

      if (buyFeeBelowFloor) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: { ...tm, lastActionMessage: buyFeeFloorMessage },
          },
        };
      }

      // Check cash & squad capacity before rolling hijack
      const availableCash = state.season.budgetState?.transferCashM ?? 0;
      if (availableCash < Math.round(feeM)) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: `이적 자금이 모자랍니다. 이적료 €${Math.round(feeM)}M, 보유 €${availableCash}M.`,
            },
          },
        };
      }

      // Rival hijacking with STRICT mutual exclusion: accepted counter-offer NEVER triggers hijacking!
      if (!skipHijackCheck && !acceptedFromCounterOffer && !state.storyMode) {
        const hijack = rollRealisticHijackBid({
          targetPlayer,
          sellingClub,
          sellingLeagueId,
          askingPriceM: Math.round(feeM),
          season: state.season,
          isWinter: true,
          bargainId,
          isBargainDeal: isBargainDeal ?? Boolean(bargainId),
          initialMoralePenalty,
          acceptedFromCounterOffer: Boolean(acceptedFromCounterOffer),
        });
        if (hijack) {
          return {
            ...state,
            season: {
              ...state.season,
              transferMarket: {
                ...tm,
                pendingHijack: hijack,
                lastActionMessage: hijack.headline,
              },
            },
          };
        }
      }

      const res = executeUserAcquireFromAiClub(state, {
        targetPlayer,
        sellingClub,
        sellingLeagueId,
        feeM,
        isLoan: false,
        initialMoralePenalty,
        isBargainDeal: Boolean(isBargainDeal || bargainId),
      });
      if (!res.acquiredPlayer || !res.state.season) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: res.error ?? '영입하지 못했습니다. 명단 인원과 자금을 확인해 주세요.',
            },
          },
        };
      }

      const acquired = res.acquiredPlayer;
      const nextBargains = (tm.winterBargainPool ?? []).map((b) =>
        b.id === bargainId || b.player.id === acquired.id
          ? { ...b, status: 'signed' as const }
          : b,
      );
      const nextLoansPool = (tm.winterLoanPool ?? []).filter(
        (l) => l.player.id !== acquired.id,
      );
      const nextAdapt = {
        ...res.state.season.playerAdaptationMatches,
        [acquired.id]: REGULAR_TRANSFER_ADAPTATION_MATCHES,
      };
      const nextStats = retagPlayerStatsOnTransfer(
        res.state.season.allPlayerStats,
        acquired,
        USER_CLUB_ID,
        state.userClub.name,
        true,
        ['league'],
      );
      const nextCupStats = retagPlayerStatsOnTransfer(
        res.state.season.cupPlayerStats,
        acquired,
        USER_CLUB_ID,
        state.userClub.name,
        true,
        ['cup'],
      );

      return {
        ...res.state,
        season: {
          ...res.state.season,
          allPlayerStats: nextStats,
          cupPlayerStats: nextCupStats,
          playerAdaptationMatches: nextAdapt,
          transferMarket: {
            ...res.state.season.transferMarket,
            attemptsRemaining: Math.max(0, tm.attemptsRemaining - 1),
            signedPlayerIds: [...tm.signedPlayerIds, acquired.id],
            winterBargainPool: nextBargains,
            winterLoanPool: nextLoansPool,
            lastActionMessage: acceptedFromCounterOffer
              ? `역제안을 받아들여 ${josa(acquired.name, '을/를')} 영입했습니다. (${sellingClub.name} → ${state.userClub.name}, €${Math.round(feeM)}M)`
              : `${josa(acquired.name, '을/를')} 영입했습니다. (${sellingClub.name} → ${state.userClub.name}, €${Math.round(feeM)}M)`,
          },
        },
      };
    }

    case 'CASH_LOAN_PLAYER': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.pendingHijack) return state;
      const ffpPolicy = getWinterFfpPolicy(
        state.season.budgetState,
        Boolean(state.storyMode),
      );
      const loansSigned = tm.winterLoansSignedCount ?? 0;
      if (loansSigned >= ffpPolicy.maxLoans) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: `6개월 임대는 ${ffpPolicy.maxLoans}명까지입니다. 이번 시장 몫은 다 썼습니다.`,
            },
          },
        };
      }
      if (tm.attemptsRemaining <= 0) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: `겨울 영입은 ${tm.maxAttempts}건까지입니다. 이번 시장 몫은 다 썼습니다.`,
            },
          },
        };
      }

      const { loanId, targetPlayer, originClub, originLeagueId, loanFeeM } =
        action.payload;
      const res = executeUserAcquireFromAiClub(state, {
        targetPlayer,
        sellingClub: originClub,
        sellingLeagueId: originLeagueId,
        feeM: loanFeeM,
        isLoan: true,
      });
      if (!res.acquiredPlayer || !res.state.season) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: res.error ?? '임대하지 못했습니다. 명단 인원과 자금을 확인해 주세요.',
            },
          },
        };
      }

      const acquired = res.acquiredPlayer;
      const nextLoansPool = (tm.winterLoanPool ?? []).map((l) =>
        l.id === loanId || l.player.id === acquired.id
          ? { ...l, status: 'signed' as const }
          : l,
      );
      const nextBargains = (tm.winterBargainPool ?? []).filter(
        (b) => b.player.id !== acquired.id,
      );
      const nextAdapt = {
        ...res.state.season.playerAdaptationMatches,
        [acquired.id]: REGULAR_TRANSFER_ADAPTATION_MATCHES,
      };
      const nextStats = retagPlayerStatsOnTransfer(
        res.state.season.allPlayerStats,
        acquired,
        USER_CLUB_ID,
        state.userClub.name,
        true,
        ['league'],
      );
      const nextCupStats = retagPlayerStatsOnTransfer(
        res.state.season.cupPlayerStats,
        acquired,
        USER_CLUB_ID,
        state.userClub.name,
        true,
        ['cup'],
      );

      return {
        ...res.state,
        season: {
          ...res.state.season,
          allPlayerStats: nextStats,
          cupPlayerStats: nextCupStats,
          playerAdaptationMatches: nextAdapt,
          transferMarket: {
            ...res.state.season.transferMarket,
            attemptsRemaining: Math.max(0, tm.attemptsRemaining - 1),
            winterLoansSignedCount: loansSigned + 1,
            signedPlayerIds: [...tm.signedPlayerIds, acquired.id],
            winterLoanPool: nextLoansPool,
            winterBargainPool: nextBargains,
            lastActionMessage: `${josa(acquired.name, '을/를')} 6개월 임대했습니다. (${originClub.name}, €${Math.round(loanFeeM)}M · 시즌이 끝나면 돌아갑니다)`,
          },
        },
      };
    }

    case 'CASH_SELL_PLAYER': {
      if (!state.season) return state;
      // v12.61: the agreed fee comes from the screen; the reducer re-checks it against the player's
      // market value so an edited payload can never mint cash. Real offers top out near +40%
      // (summer premium bids) with a €25M floor, so the ceiling sits above every genuine offer.
      const sellTarget = [...state.starters, ...state.bench].find(
        (p): p is Player => Boolean(p) && p!.id === action.payload.playerId,
      );
      if (!sellTarget) return state;
      const sellCeilingM = Math.max(
        CASH_SELL_MIN_CEILING_M,
        Math.round(computePlayerMarketValueM(sellTarget) * CASH_SELL_MAX_OFFER_RATIO) + 2,
      );
      const requestedCashM = Number(action.payload.cashM);
      if (!Number.isFinite(requestedCashM) || requestedCashM < 0) return state;
      const sellPayload =
        requestedCashM > sellCeilingM ? { ...action.payload, cashM: sellCeilingM } : action.payload;
      if (state.phase === 'offseason' && state.dynasty?.offseason) {
        return handleOffseasonDirectCashSell(state, sellPayload);
      }
      if (!state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.pendingHijack) return state;

      const { playerId, buyingClub, buyingLeagueId, cashM, isQuickSale } = sellPayload;
      if (isQuickSale && (tm.quickSaleUsedPlayerIds ?? []).includes(playerId)) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: '급매는 선수당 한 번뿐입니다. 이 선수는 이미 썼습니다.',
            },
          },
        };
      }
      const res = executeUserSellToAiClub(state, {
        playerId,
        buyingClub,
        buyingLeagueId,
        cashM,
      });
      if (!res.soldPlayer || !res.state.season) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: res.error ?? '팔지 못했습니다. 명단 인원을 확인해 주세요.',
            },
          },
        };
      }

      const sold = res.soldPlayer;
      const nextMega =
        tm.winterMegaOffer && tm.winterMegaOffer.player.id === sold.id
          ? { ...tm.winterMegaOffer, status: 'rejected' as const }
          : tm.winterMegaOffer;
      const nextStats =
        buyingLeagueId === res.state.season.leagueId
          ? retagPlayerStatsOnTransfer(
              res.state.season.allPlayerStats,
              sold,
              buyingClub.id,
              buyingClub.name,
              false,
              ['league'],
            )
          : res.state.season.allPlayerStats;
      const nextQuickUsed = isQuickSale
        ? Array.from(new Set([...(tm.quickSaleUsedPlayerIds ?? []), sold.id]))
        : tm.quickSaleUsedPlayerIds ?? [];

      const grossFeeM = res.grossCashM ?? Math.round(cashM);
      const commissionFeeM = res.commissionFeeM ?? 0;
      const netCashM = res.netCashM ?? grossFeeM;

      return {
        ...res.state,
        season: {
          ...res.state.season,
          allPlayerStats: nextStats,
          seasonTurnoverCount: (res.state.season.seasonTurnoverCount ?? 0) + 1,
          transferMarket: {
            ...res.state.season.transferMarket,
            winterMegaOffer: nextMega,
            soldPlayerIds: [...(tm.soldPlayerIds ?? []), sold.id],
            quickSaleUsedPlayerIds: nextQuickUsed,
            lastActionMessage: isQuickSale
              ? `급매(-30%): ${sold.name} → ${buyingClub.name} (합의 €${grossFeeM}M · 수수료(-15%) -€${commissionFeeM}M → 실수령 +€${netCashM}M)`
              : `매각: ${sold.name} → ${buyingClub.name} (합의 €${grossFeeM}M · 수수료(-15%) -€${commissionFeeM}M → 실수령 +€${netCashM}M)`,
          },
        },
      };
    }

    case 'RECORD_FAILED_NEGOTIATION': {
      if (!state.season) return state;
      const { playerId, message } = action.payload;
      if (state.phase === 'offseason' && state.dynasty?.offseason) {
        const off = state.dynasty.offseason;
        const nextFailed = Array.from(
          new Set([...(off.failedNegotiationIds ?? []), playerId]),
        );
        return {
          ...state,
          dynasty: {
            ...state.dynasty,
            offseason: {
              ...off,
              failedNegotiationIds: nextFailed,
              summerLastMessage: message ?? off.summerLastMessage,
            },
          },
        };
      }
      if (!state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      const nextFailed = Array.from(
        new Set([...(tm.failedNegotiationIds ?? []), playerId]),
      );
      return {
        ...state,
        season: {
          ...state.season,
          transferMarket: {
            ...tm,
            failedNegotiationIds: nextFailed,
            lastActionMessage: message ?? tm.lastActionMessage,
          },
        },
      };
    }

    case 'RECORD_PITCHED_SALE': {
      if (!state.season) return state;
      const { playerId } = action.payload;
      if (state.phase === 'offseason' && state.dynasty?.offseason) {
        const off = state.dynasty.offseason;
        const nextPitched = Array.from(
          new Set([...(off.pitchedSalePlayerIds ?? []), playerId]),
        );
        return {
          ...state,
          dynasty: {
            ...state.dynasty,
            offseason: {
              ...off,
              pitchedSalePlayerIds: nextPitched,
            },
          },
        };
      }
      if (!state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      const nextPitched = Array.from(
        new Set([...(tm.pitchedSalePlayerIds ?? []), playerId]),
      );
      return {
        ...state,
        season: {
          ...state.season,
          transferMarket: {
            ...tm,
            pitchedSalePlayerIds: nextPitched,
          },
        },
      };
    }

    case 'CASH_DECIDE_MEGA_OFFER': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      const mega = tm.winterMegaOffer;
      if (!mega || mega.status !== 'pending') return state;

      if (action.payload.decision === 'rejected') {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              winterMegaOffer: { ...mega, status: 'rejected' },
              lastActionMessage: `${mega.buyingClub.name}의 ${mega.player.name} 영입 제안(€${mega.offerCashM}M)을 거절했습니다.`,
            },
          },
        };
      }

      const res = executeUserSellToAiClub(state, {
        playerId: mega.player.id,
        buyingClub: mega.buyingClub,
        buyingLeagueId: mega.buyingLeagueId,
        cashM: mega.offerCashM,
      });
      if (!res.soldPlayer || !res.state.season) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: res.error ?? '제안을 받아들이지 못했습니다. 명단 인원을 확인해 주세요.',
            },
          },
        };
      }

      const sold = res.soldPlayer;
      const nextStats =
        mega.buyingLeagueId === res.state.season.leagueId
          ? retagPlayerStatsOnTransfer(
              res.state.season.allPlayerStats,
              sold,
              mega.buyingClub.id,
              mega.buyingClub.name,
              false,
              ['league'],
            )
          : res.state.season.allPlayerStats;

      const grossFeeM = res.grossCashM ?? mega.offerCashM;
      const commissionFeeM = res.commissionFeeM ?? 0;
      const netCashM = res.netCashM ?? grossFeeM;

      return {
        ...res.state,
        season: {
          ...res.state.season,
          allPlayerStats: nextStats,
          seasonTurnoverCount: (res.state.season.seasonTurnoverCount ?? 0) + 1,
          transferMarket: {
            ...res.state.season.transferMarket,
            winterMegaOffer: { ...mega, status: 'accepted' },
            soldPlayerIds: [...(tm.soldPlayerIds ?? []), sold.id],
            lastActionMessage: `제안 수락: ${sold.name} → ${mega.buyingClub.name} (합의 €${grossFeeM}M · 수수료(-15%) -€${commissionFeeM}M → 실수령 +€${netCashM}M)`,
          },
        },
      };
    }

    case 'CASH_RELEASE_PLAYER': {
      if (!state.season) return state;
      if (state.phase === 'offseason' && state.dynasty?.offseason) {
        return handleOffseasonReleaseToFa(state, action.payload.playerId);
      }
      if (!state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.pendingHijack) return state;

      const res = executeUserReleaseToFa(state, action.payload.playerId);
      if (!res.releasedPlayer || !res.state.season) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: res.error ?? '내보내지 못했습니다. 명단 인원을 확인해 주세요.',
            },
          },
        };
      }

      const rel = res.releasedPlayer;
      const nextMega =
        tm.winterMegaOffer && tm.winterMegaOffer.player.id === rel.id
          ? { ...tm.winterMegaOffer, status: 'rejected' as const }
          : tm.winterMegaOffer;

      return {
        ...res.state,
        season: {
          ...res.state.season,
          seasonTurnoverCount: (res.state.season.seasonTurnoverCount ?? 0) + 1,
          transferMarket: {
            ...res.state.season.transferMarket,
            winterMegaOffer: nextMega,
            lastActionMessage: state.storyMode
              ? `${josa(rel.name, '을/를')} 내보냈습니다. FA 명단에 올랐습니다.`
              : buildReleaseMessage(res.state.season, rel),
          },
        },
      };
    }

    case 'CASH_SIGN_FREE_AGENT': {
      if (!state.season) return state;
      if (state.phase === 'offseason' && state.dynasty?.offseason) {
        return handleOffseasonSignFreeAgent(state, action.payload);
      }
      if (!state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.pendingHijack) return state;

      const { playerId, feeM, emergencyFree } = action.payload;
      if (!emergencyFree && tm.attemptsRemaining <= 0) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: `겨울 영입은 ${tm.maxAttempts}건까지입니다. 이번 시장 몫은 다 썼습니다.`,
            },
          },
        };
      }

      const res = executeUserSignFromFreeAgentPool(state, {
        playerId,
        feeM,
        emergencyFree,
      });
      if (!res.signedPlayer || !res.state.season) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: res.error ?? 'FA를 데려오지 못했습니다. 명단 인원과 자금을 확인해 주세요.',
            },
          },
        };
      }

      const signed = res.signedPlayer;
      const nextStats = retagPlayerStatsOnTransfer(
        res.state.season.allPlayerStats,
        signed,
        USER_CLUB_ID,
        state.userClub.name,
        true,
        ['league'],
      );
      const nextCupStats = retagPlayerStatsOnTransfer(
        res.state.season.cupPlayerStats,
        signed,
        USER_CLUB_ID,
        state.userClub.name,
        true,
        ['cup'],
      );

      const signedState: GameState = {
        ...res.state,
        season: {
          ...res.state.season,
          allPlayerStats: nextStats,
          cupPlayerStats: nextCupStats,
          transferMarket: {
            ...res.state.season.transferMarket,
            attemptsRemaining: emergencyFree
              ? tm.attemptsRemaining
              : Math.max(0, tm.attemptsRemaining - 1),
            signedPlayerIds: [...tm.signedPlayerIds, signed.id],
            lastActionMessage: emergencyFree
              ? `긴급 FA 영입(€0): ${signed.name} (${signed.position} · OVR ${signed.ovr})`
              : `FA 영입: ${signed.name} (${signed.position} · OVR ${signed.ovr})`,
          },
        },
      };
      return syncOrRotateAlwaysFaMarket(signedState, { sanitizeOnly: true });
    }

    case 'CASH_RESOLVE_HIJACK': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      const hijack = tm.pendingHijack;
      if (!hijack) return state;

      if (action.payload.decision === 'match') {
        const totalFeeM = hijack.originalCashOfferM + hijack.matchCashRequiredM;
        const availableCash = state.season.budgetState?.transferCashM ?? 0;
        if (availableCash < totalFeeM) {
          return {
            ...state,
            season: {
              ...state.season,
              transferMarket: {
                ...tm,
                lastActionMessage: `이적 자금이 모자랍니다. 총 €${totalFeeM}M, 보유 €${availableCash}M.`,
              },
            },
          };
        }
        const sellingClub: Club =
          state.season.clubs.find((c) => c.id === hijack.sellingClubId || c.name === hijack.sellingClubName) ??
          Object.values(state.season.otherLeagues ?? {})
            .flatMap((bg) => bg?.clubs ?? [])
            .find((c) => c.id === hijack.sellingClubId || c.name === hijack.sellingClubName) ??
          hijack.hijackingClub;
        const sellingLeagueId: LeagueId =
          hijack.sellingLeagueId === 'LEGEND'
            ? state.season.leagueId
            : hijack.sellingLeagueId;

        const res = executeUserAcquireFromAiClub(state, {
          targetPlayer: hijack.targetPlayer,
          sellingClub,
          sellingLeagueId,
          feeM: totalFeeM,
          isLoan: false,
          initialMoralePenalty: hijack.initialMoralePenalty,
        });
        if (!res.acquiredPlayer || !res.state.season) {
          return {
            ...state,
            season: {
              ...state.season,
              transferMarket: {
                ...tm,
                pendingHijack: null,
                lastActionMessage: res.error ?? '맞불을 놓지 못했습니다. 명단 인원과 자금을 확인해 주세요.',
              },
            },
          };
        }
        const acquired = res.acquiredPlayer;
        const nextBargains = (tm.winterBargainPool ?? []).map((b) =>
          b.id === hijack.bargainId || b.player.id === acquired.id
            ? { ...b, status: 'signed' as const }
            : b,
        );
        const nextAdapt = {
          ...res.state.season.playerAdaptationMatches,
          [acquired.id]: REGULAR_TRANSFER_ADAPTATION_MATCHES,
        };
        const nextStats = retagPlayerStatsOnTransfer(
          res.state.season.allPlayerStats,
          acquired,
          USER_CLUB_ID,
          state.userClub.name,
          true,
          ['league'],
        );
        const nextCupStats = retagPlayerStatsOnTransfer(
          res.state.season.cupPlayerStats,
          acquired,
          USER_CLUB_ID,
          state.userClub.name,
          true,
          ['cup'],
        );
        return {
          ...res.state,
          season: {
            ...res.state.season,
            allPlayerStats: nextStats,
            cupPlayerStats: nextCupStats,
            playerAdaptationMatches: nextAdapt,
            transferMarket: {
              ...res.state.season.transferMarket,
              pendingHijack: null,
              attemptsRemaining: Math.max(0, tm.attemptsRemaining - 1),
              signedPlayerIds: [...tm.signedPlayerIds, acquired.id],
              winterBargainPool: nextBargains,
              lastActionMessage: `${josa(hijack.hijackingClub.name, '을/를')} 제치고 ${josa(acquired.name, '을/를')} 데려왔습니다. 총 €${totalFeeM}M (추가 €${hijack.matchCashRequiredM}M)`,
            },
          },
        };
      }

      // Fold: rival club signs the target player (with 16-man trim to FA & selling club refill — 0 duplicates!)
      const nextSeasonWithRival = addPlayerToAiClubRoster({
        season: state.season,
        targetClub: hijack.hijackingClub,
        targetLeagueId: hijack.hijackingLeagueId,
        player: hijack.targetPlayer,
      });
      const totalHijackFeeM =
        hijack.originalCashOfferM + hijack.matchCashRequiredM;
      const hijackCue = {
        id: `hijack-w-${state.season.currentRound}-${hijack.targetPlayer.id}`,
        kind: 'hijack_stolen' as const,
        round: Math.max(1, state.season.currentRound),
        playerId: hijack.targetPlayer.id,
        playerName: hijack.targetPlayer.name,
        position: hijack.targetPlayer.position,
        ovr: hijack.targetPlayer.ovr,
        clubName: hijack.hijackingClub.name,
        feeM: totalHijackFeeM,
        reason: hijack.hijackReason,
      };
      const hijackWorldLog = {
        playerId: hijack.targetPlayer.id,
        playerName: hijack.targetPlayer.name,
        ovr: hijack.targetPlayer.ovr,
        age: getPlayerAge(hijack.targetPlayer),
        position: hijack.targetPlayer.position,
        fromClubName: hijack.sellingClubName,
        toClubName: hijack.hijackingClub.name,
        leagueId: hijack.hijackingLeagueId,
        feeM: totalHijackFeeM,
        round: Math.max(1, state.season.currentRound),
        seasonNumber: state.season.seasonNumber ?? 1,
        occurredPhase: 'mid_season' as const,
        occurredRound: Math.max(1, state.season.currentRound),
      };
      const nextBargains = (tm.winterBargainPool ?? []).filter(
        (b) => b.player.id !== hijack.targetPlayer.id,
      );
      const nextLoansPool = (tm.winterLoanPool ?? []).filter(
        (l) => l.player.id !== hijack.targetPlayer.id,
      );
      const nextFailedNeg = Array.from(
        new Set([...(tm.failedNegotiationIds ?? []), hijack.targetPlayer.id]),
      );
      return dedupeRosterPools({
        ...state,
        season: {
          ...nextSeasonWithRival,
          worldTransferLogs: [
            hijackWorldLog,
            ...(nextSeasonWithRival.worldTransferLogs ?? []),
          ].slice(0, 14),
          hijackedOutPlayerIds: Array.from(
            new Set([
              ...(nextSeasonWithRival.hijackedOutPlayerIds ?? []),
              hijack.targetPlayer.id,
            ]),
          ),
          recentMarketNewsCues: [
            hijackCue,
            ...(nextSeasonWithRival.recentMarketNewsCues ?? []).filter(
              (c) => c.id !== hijackCue.id,
            ),
          ].slice(0, 12),
          transferMarket: {
            ...nextSeasonWithRival.transferMarket,
            pendingHijack: null,
            failedNegotiationIds: nextFailedNeg,
            winterBargainPool: nextBargains,
            winterLoanPool: nextLoansPool,
            lastActionMessage: `${josa(hijack.targetPlayer.name, '이/가')} ${josa(hijack.hijackingClub.name, '을/를')} 택했습니다.`,
          },
        },
      });
    }

    case 'CALL_UP_ACADEMY_YOUTH': {
      if (!state.season) return state;
      const res = executeAcademyYouthCallUp(state, action.payload);
      if (!res.promotedPlayer) return state;
      return res.state;
    }

    case 'SIGN_ALWAYS_FA_PLAYER': {
      if (!state.season) return state;
      const res = executeAlwaysFaSigning(state, action.payload);
      if (!res.signedPlayer) return state;
      return res.state;
    }

    case 'TRANSFER_CLOSE_WINDOW': {
      if (!state.season || !state.season.transferMarket.isOpen) return state;
      const tm = state.season.transferMarket;
      if (tm.pendingHijack) return state;

      // Strict Closing Gate: exact 16 players + GK>=1 (16..18 + GK>=1 in Story Mode)
      const closeGate = validateMarketCloseGate(
        state.starters,
        state.bench,
        Boolean(state.storyMode),
      );
      if (!closeGate.canClose) {
        return {
          ...state,
          season: {
            ...state.season,
            transferMarket: {
              ...tm,
              lastActionMessage: closeGate.reason,
            },
          },
        };
      }

      const normalizedSquad = normalizeSquadTo16(
        state.starters,
        state.bench,
        Boolean(state.storyMode),
      );
      const nextCompleted = Array.from(
        new Set([...tm.completedWindows, tm.windowIndex]),
      );

      // Legacy safety: if somehow in special_transfer, advance cleanly
      const nextUcl =
        tm.isUclSpecial && state.season.ucl?.stage === 'special_transfer'
          ? {
              ...state.season.ucl,
              stage: state.season.ucl.isDirectR16
                ? ('r16' as const)
                : ('league_phase' as const),
            }
          : state.season.ucl;

      // v11.2.0: Execute 2~4 real inter-club mid-season deals across Big-5 leagues on regular window close
      let nextClubs = state.season.clubs;
      let nextAiRosters = state.season.aiRosters;
      let nextOtherLeagues = state.season.otherLeagues;
      let nextWorldLogs = state.season.worldTransferLogs ?? [];
      let nextSeasonBetrayals = state.season.rivalBetrayalEvents ?? [];
      let nextDynasty = state.dynasty;

      if (!tm.isUclSpecial && !state.storyMode) {
        const userOwnedIds = new Set<string>(
          [...normalizedSquad.starters, ...normalizedSquad.bench]
            .filter((p): p is Player => p !== null)
            .map((p) => p.id),
        );
        const curSeasonNum = (state.season.seasonNumber ??
          state.dynasty?.currentSeasonNumber ??
          1) as DynastySeasonNumber;
        const midRes = executeMidSeasonWorldTransfers({
          userLeagueId: state.season.leagueId,
          userLeagueClubs: state.season.clubs,
          userAiRosters: state.season.aiRosters,
          userLeagueStandings: state.season.standings,
          otherLeagues: state.season.otherLeagues,
          userOwnedIds,
          retiredPlayerIds: state.dynasty?.retiredPlayerIds ?? [],
          formerUserPlayers: state.dynasty?.formerUserPlayers ?? {},
          round: Math.max(1, state.season.currentRound),
          seasonNumber: curSeasonNum,
        });
        nextClubs = midRes.nextUserLeagueClubs;
        nextAiRosters = midRes.nextUserAiRosters;
        nextOtherLeagues = midRes.nextOtherLeagues;
        nextWorldLogs = [...midRes.transfers, ...nextWorldLogs].slice(0, 14);
        nextSeasonBetrayals = [
          ...midRes.rivalBetrayals,
          ...nextSeasonBetrayals,
        ].slice(0, 8);
        if (nextDynasty && (midRes.transfers.length > 0 || midRes.rivalBetrayals.length > 0)) {
          nextDynasty = {
            ...nextDynasty,
            recentWorldTransfers: [
              ...midRes.transfers,
              ...(nextDynasty.recentWorldTransfers ?? []),
            ].slice(0, 14),
            rivalBetrayalEvents: [
              ...midRes.rivalBetrayals,
              ...(nextDynasty.rivalBetrayalEvents ?? []),
            ].slice(0, 10),
          };
        }
      }

      const closedSeasonBase: SeasonState = {
        ...state.season,
        clubs: nextClubs,
        aiRosters: nextAiRosters,
        otherLeagues: nextOtherLeagues,
        worldTransferLogs: nextWorldLogs,
        rivalBetrayalEvents: nextSeasonBetrayals,
        ucl: nextUcl,
        acquiredInCurrentWindowIds: [],
        transferMarket: createClosedTransferState(
          nextCompleted,
          tm.history,
          tm.tradeHistory ?? [],
        ),
      };
      const finalClosedSeason = state.storyMode
        ? closedSeasonBase
        : deduplicateSeasonWorldRosters({
            season: closedSeasonBase,
            userOwnedIds: new Set(
              [...normalizedSquad.starters, ...normalizedSquad.bench]
                .filter((p): p is Player => p !== null)
                .map((p) => p.id),
            ),
            retiredPlayerIds: state.dynasty?.retiredPlayerIds ?? [],
          });

      const closedState: GameState = {
        ...state,
        starters: normalizedSquad.starters,
        bench: normalizedSquad.bench,
        ...(nextDynasty !== state.dynasty ? { dynasty: nextDynasty } : {}),
        ...(state.storyMode
          ? {
              storyMode: {
                ...state.storyMode,
                signingsThisWindow: 0,
              },
            }
          : {}),
        season: finalClosedSeason,
      };
      return dedupeRosterPools(
        state.storyMode ? closedState : normalizeAllBig5ClubsTo16(closedState),
      );
    }

    case 'HIRE_STAFF_COACH': {
      if (!state.season) return state;
      const sc = state.season.staffCoach;
      if (!sc || !sc.pendingSelection || sc.completed) return state;
      if (!sc.offeredCoachIds.includes(action.payload.coachId)) return state;
      return {
        ...state,
        season: {
          ...state.season,
          staffCoach: {
            ...sc,
            hiredCoachId: action.payload.coachId,
            pendingSelection: false,
            completed: true,
            hiredRound: Math.max(1, state.season.currentRound),
          },
        },
      };
    }

    case 'SKIP_STAFF_COACH': {
      if (!state.season) return state;
      const sc = state.season.staffCoach;
      if (!sc || !sc.pendingSelection) return state;
      return {
        ...state,
        season: {
          ...state.season,
          staffCoach: {
            ...sc,
            pendingSelection: false,
            completed: true,
          },
        },
      };
    }

    case 'DISMISS_FFP_OPENING_NOTICE': {
      if (!state.season?.pendingFfpOpeningNotice) return state;
      return {
        ...state,
        season: {
          ...state.season,
          pendingFfpOpeningNotice: false,
        },
      };
    }

    case 'DISMISS_KICKOFF_BRIEFING': {
      if (!state.season?.pendingKickoffBriefing) return state;
      return {
        ...state,
        season: {
          ...state.season,
          pendingKickoffBriefing: false,
        },
      };
    }

    case 'DISMISS_MID_SEASON_REVIEW': {
      if (!state.season?.pendingMidSeasonReview) return state;
      return {
        ...state,
        season: {
          ...state.season,
          pendingMidSeasonReview: false,
          midSeasonReviewShown: true,
        },
      };
    }

    case 'DISMISS_MONTHLY_AWARD_MODAL': {
      if (!state.season?.monthlyAwards?.pendingAwardModal) return state;
      return {
        ...state,
        season: {
          ...state.season,
          monthlyAwards: {
            ...state.season.monthlyAwards,
            pendingAwardModal: null,
          },
        },
      };
    }

    case 'DISMISS_ADAPTATION_ALERT': {
      if (!state.season?.tacticalAdaptation?.pendingAlert) return state;
      return {
        ...state,
        season: {
          ...state.season,
          tacticalAdaptation: {
            ...state.season.tacticalAdaptation,
            pendingAlert: null,
          },
        },
      };
    }

    case 'DISMISS_AWAKENING_ALERT': {
      if (!state.season?.pendingAwakeningAlerts?.length) return state;
      return {
        ...state,
        season: {
          ...state.season,
          pendingAwakeningAlerts: state.season.pendingAwakeningAlerts.slice(1),
        },
      };
    }

    case 'DISMISS_PREMONITION_ALERT': {
      if (!state.season?.pendingPremonitionAlerts?.length) return state;
      return {
        ...state,
        season: {
          ...state.season,
          pendingPremonitionAlerts: state.season.pendingPremonitionAlerts.slice(1),
        },
      };
    }

    case 'TOGGLE_FOCUSED_DEVELOPMENT_PLAYER': {
      if (!state.season) return state;
      const { playerId } = action.payload;
      const prevIds = state.season.focusedDevelopmentPlayerIds ?? [];
      if (prevIds.includes(playerId)) {
        return {
          ...state,
          season: {
            ...state.season,
            focusedDevelopmentPlayerIds: prevIds.filter((id) => id !== playerId),
          },
        };
      }
      if (prevIds.length >= MAX_FOCUSED_DEVELOPMENT_PLAYERS) {
        return state;
      }
      const allSquad = [
        ...state.starters.filter((p): p is Player => p !== null),
        ...state.bench.filter((p): p is Player => p !== null),
      ];
      const target = allSquad.find((p) => p.id === playerId);
      if (
        !target ||
        !isEligibleForFocusedDevelopment(target, state.season.awakenedPlayers)
      ) {
        return state;
      }
      return {
        ...state,
        season: {
          ...state.season,
          focusedDevelopmentPlayerIds: [...prevIds, playerId],
        },
      };
    }

    case 'ENTER_UCL_MODE': {
      if (!state.season || state.phase !== 'season_end') return state;
      const userRank = getUserRank(state.season.standings, USER_CLUB_ID);
      if (!state.storyMode && userRank > 4) return state;

      // If UCL already created, switch back into UCL phase (auto-migrating any legacy special_transfer stage)
      if (state.season.ucl) {
        const safeUcl =
          state.season.ucl.stage === 'special_transfer'
            ? {
                ...state.season.ucl,
                stage: state.season.ucl.isDirectR16
                  ? ('r16' as const)
                  : ('league_phase' as const),
              }
            : state.season.ucl;
        return {
          ...state,
          phase: 'ucl',
          season: {
            ...state.season,
            ucl: safeUcl,
          },
        };
      }

      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const chem = calculateChemistry(
        state.formation,
        filledStarters,
        state.season.defaultTactic,
        state.manager.traitId,
        undefined,
        { userClubName: state.userClub.name },
      );
      const ratings = calculateTeamRatings(
        state.formation,
        filledStarters,
        chem.total,
        state.manager.traitId,
        chem.slotSynergies,
        state.season.defaultTactic,
      );
      const userClubEntry = buildUserClubEntry(
        state.userClub,
        state.formation,
        state.season.defaultTactic,
        filledStarters,
        ratings,
      );

      const { ownedIds, excludeIds } = buildUserExclusionSets(
        filledStarters,
        filledBench,
        state.season.departedPlayerIds,
      );

      // Story Mode: jump directly to authentic 16-team UCL Round of 16 (no UCL special transfer market)
      if (state.storyMode) {
        const prep = state.storyMode.uclR16Prepared;
        if (!state.storyMode.hasUcl || !prep) return state;
        const mergedAiRosters: Record<string, Player[]> = { ...prep.aiRosters };
        // Keep latest post-transfer rosters for domestic league rivals in UCL R16
        for (const c of prep.clubs) {
          if (c.id !== USER_CLUB_ID && state.season.aiRosters[c.id]) {
            mergedAiRosters[c.id] = state.season.aiRosters[c.id];
          }
        }
        const { ucl, uclPlayerStats } = createStoryUclR16State({
          seasonLabel: prep.seasonLabel,
          userClub: userClubEntry,
          userSquad: [...filledStarters, ...filledBench],
          clubs: prep.clubs,
          aiRosters: mergedAiRosters,
          pairings: prep.pairings,
          originLabels: prep.originLabels,
          excludeIds,
          ownedIds,
          startWithSpecialTransfer: false,
        });
        const closedTransfer = createClosedTransferState(
          state.season.transferMarket.completedWindows,
          state.season.transferMarket.history,
          state.season.transferMarket.tradeHistory ?? [],
        );
        return {
          ...state,
          phase: 'ucl',
          storyMode: {
            ...state.storyMode,
            signingsThisWindow: 0,
          },
          season: {
            ...state.season,
            ucl,
            uclPlayerStats,
            userUclMatchHistory: [],
            transferMarket: closedTransfer,
            liveHalftime: null,
          },
        };
      }

      const { ucl, uclPlayerStats } = createUclTournamentState({
        userLeagueId: state.season.leagueId,
        userClub: userClubEntry,
        userSquad: [...filledStarters, ...filledBench],
        userLeagueClubs: state.season.clubs,
        userLeagueStandings: state.season.standings,
        userAiRosters: state.season.aiRosters,
        otherLeagues: state.season.otherLeagues,
        excludeIds,
        ownedIds,
        userParticipated: true,
        externalRostersOverride: hydrateDynastyExternalRosters(
          state.dynasty?.uclExternalRosters,
        ),
      });

      const closedTransfer = createClosedTransferState(
        state.season.transferMarket.completedWindows,
        state.season.transferMarket.history,
        state.season.transferMarket.tradeHistory ?? [],
      );

      return {
        ...state,
        phase: 'ucl',
        season: {
          ...state.season,
          ucl,
          uclPlayerStats,
          userUclMatchHistory: [],
          transferMarket: closedTransfer,
          liveHalftime: null,
        },
      };
    }

    case 'MARK_CUP_CELEBRATED': {
      if (!state.season) return state;
      return {
        ...state,
        season: {
          ...state.season,
          cupChampionCelebrated: true,
        },
      };
    }

    case 'DISMISS_LEAGUE_FINALE_BANNER': {
      if (!state.season?.pendingLeagueFinaleBanner) return state;
      return {
        ...state,
        season: {
          ...state.season,
          pendingLeagueFinaleBanner: false,
        },
      };
    }

    case 'DISMISS_UCL_LP_STANDINGS_NOTICE': {
      if (!state.season?.ucl?.lpStandingsNoticePending) return state;
      return {
        ...state,
        season: {
          ...state.season,
          ucl: {
            ...state.season.ucl,
            lpStandingsNoticePending: false,
          },
        },
      };
    }

    case 'DISMISS_UCL_MILESTONE': {
      const currentMs = state.season?.ucl?.pendingMilestoneStage ?? null;
      if (!state.season?.ucl || !currentMs) return state;
      if (action.payload?.keepChampion && currentMs === 'champion') {
        return state;
      }
      return {
        ...state,
        season: {
          ...state.season,
          ucl: {
            ...state.season.ucl,
            pendingMilestoneStage: null,
          },
        },
      };
    }

    case 'SIMULATE_UCL_LEAGUE_PHASE_TO_END': {
      if (state.phase !== 'ucl' || !state.season || !state.season.ucl) {
        return state;
      }
      if (
        state.season.transferMarket.isOpen ||
        state.season.liveHalftime ||
        Boolean(state.season.managerEvents?.activeEvent) ||
        Boolean(state.season.managerEvents?.lastResolution)
      ) {
        return state;
      }
      if (
        state.season.ucl.stage !== 'league_phase' ||
        state.season.ucl.leaguePhaseRound >= 8
      ) {
        return state;
      }

      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const activeTactic = resolveSkipMatchTactic(
        state.season,
        state.formation,
        state.manager.traitId,
      );
      const readSide = (starters: Player[]) =>
        computeUserChemAndRatings({
          userClubName: state.userClub.name,
          formation: state.formation,
          starters,
          tactic: activeTactic,
          managerTraitId: state.manager.traitId,
          season: state.season,
        });
      const { ratings } = readSide(filledStarters);
      const syncedUcl = {
        ...state.season.ucl,
        clubs: state.season.ucl.clubs.map((c) =>
          c.id === USER_CLUB_ID
            ? {
                ...c,
                formation: state.formation,
                defaultTactic: state.season!.defaultTactic,
                att: ratings.att,
                mid: ratings.mid,
                def: ratings.def,
              }
            : c,
        ),
      };

      const workingConditions: PlayerConditionMap = {
        ...state.season.playerConditions,
      };
      const { ownedIds, excludeIds } = buildUserExclusionSets(
        filledStarters,
        filledBench,
        state.season.departedPlayerIds,
      );

      let lpUclOddsHist = state.season.uclTitleOddsHistory ?? [];
      let lpBallonOddsHist = state.season.ballonDorOddsHistory ?? [];
      if (lpUclOddsHist.length === 0 || lpBallonOddsHist.length === 0) {
        const initOdds = appendUclAndBallonDorOddsSnapshots({
          season: state.season,
          uclOverride: syncedUcl,
          uclPlayerStatsOverride: state.season.uclPlayerStats,
          prevUclHistory: lpUclOddsHist,
          prevBallonHistory: lpBallonOddsHist,
          userStarters: state.starters,
          userBench: state.bench,
        });
        lpUclOddsHist = initOdds.uclTitleOddsHistory;
        lpBallonOddsHist = initOdds.ballonDorOddsHistory;
      }

      const stopAtSpotlight = Boolean(action.payload?.stopAtSpotlight);
      const isStoryMode = Boolean(state.storyMode);
      let nextTrackers = state.season.achievementTrackers;
      let rollingSeason: SeasonState = { ...state.season, nextMatchTactic: null };
      const run = playUclRun({
        ucl: syncedUcl,
        uclPlayerStats: state.season.uclPlayerStats,
        conditions: workingConditions,
        sideFor: (conditions) =>
          resolveMatchdaySide({
            starters: state.starters,
            bench: state.bench,
            conditionMap: conditions,
            formation: state.formation,
            managerTraitId: state.manager.traitId,
            playerTactics: state.playerTactics,
          }),
        simulate: ({ ucl, uclPlayerStats, side, conditions, onStepComplete }) => {
          const { chem, ratings: sideRatings, staffCoachId } = readSide(side.starters);
          return simulateUclLeaguePhaseToEnd({
            ucl,
            uclPlayerStats,
            conditionMap: conditions,
            excludeIds,
            ownedIds,
            onStepComplete,
            shouldStopBeforeMatch: stopAtSpotlight
              ? (stepUcl) =>
                  shouldBlockSkipForSpotlight(
                    evaluateNextUpcomingSpotlightForState({
                      phase: 'ucl',
                      season: state.season,
                      dynasty: state.dynasty,
                      starters: state.starters,
                      bench: state.bench,
                      isStoryMode,
                      uclOverride: stepUcl,
                    }),
                    { isStoryMode },
                  )
              : undefined,
            userContext: {
              userClubId: USER_CLUB_ID,
              starters: applyConditionToPlayers(
                side.starters,
                conditions,
                rollingSeason.managerEvents?.teamMorale ?? 0,
              ),
              bench: side.fitBench,
              formation: state.formation,
              tactic: activeTactic,
              chemistry: chem.total,
              ratings: sideRatings,
              slotSynergies: chem.slotSynergies,
              managerTraitId: state.manager.traitId,
              staffCoachId,
              tacticalHistory: state.season!.tacticalAdaptation?.history,
              competition: 'ucl',
              allowAutoSubs: true,
              playerTactics: side.playerTactics,
              teamStyle: state.teamStyle,
              roleFamiliarity: state.season!.roleFamiliarity,
              focusedDevelopmentPlayerIds: state.season!.focusedDevelopmentPlayerIds,
            },
          });
        },
        settleMatch: (match, side, conditions, view) => {
          nextTrackers = updateTrackersForUserMatch(nextTrackers, match);
          rollingSeason = withUclRunView(rollingSeason, state.season!, view, conditions);
          const post = applyPostUserMatchConditionAndEvents({
            season: rollingSeason,
            workingConditions: conditions,
            formation: state.formation,
            tactic: activeTactic,
            managerTraitId: state.manager.traitId,
            starters: side.starterSlots,
            bench: side.benchSlots,
            savedStarters: state.starters,
            userMatchResult: match,
            competition: 'ucl',
            round: match.round,
            isShortRest: true,
            teamName: state.userClub.name,
            managerName: state.manager.name,
            allowEventTrigger: false,
            playerTactics: state.playerTactics,
          });
          rollingSeason = mergePostMatchUpdatesToSeason(rollingSeason, post);
          return post.playerConditions;
        },
        onStepKept: (stepUcl, stepStats) => {
          const stepOdds = appendUclAndBallonDorOddsSnapshots({
            season: state.season!,
            uclOverride: stepUcl,
            uclPlayerStatsOverride: stepStats,
            prevUclHistory: lpUclOddsHist,
            prevBallonHistory: lpBallonOddsHist,
            userStarters: state.starters,
            userBench: state.bench,
          });
          lpUclOddsHist = stepOdds.uclTitleOddsHistory;
          lpBallonOddsHist = stepOdds.ballonDorOddsHistory;
        },
      });
      rollingSeason = noteInjuryCovers(
        {
          ...withUclRunView(rollingSeason, state.season, run, run.conditions),
          uclTitleOddsHistory: lpUclOddsHist,
          ballonDorOddsHistory: lpBallonOddsHist,
        },
        run.covers,
        state.formation,
      );

      return {
        ...state,
        season: {
          ...rollingSeason,
          achievementTrackers: nextTrackers,
        },
      };
    }

    case 'SIMULATE_UCL_PLAYOFF_BYE': {
      if (state.phase !== 'ucl' || !state.season || !state.season.ucl) {
        return state;
      }
      if (state.season.ucl.stage !== 'playoff') return state;
      const workingConditions: PlayerConditionMap = {
        ...state.season.playerConditions,
      };
      const { ownedIds, excludeIds } = buildUserExclusionSets(
        state.starters,
        state.bench,
        state.season.departedPlayerIds,
      );
      let poUclOddsHist = state.season.uclTitleOddsHistory ?? [];
      let poBallonOddsHist = state.season.ballonDorOddsHistory ?? [];
      const res = advanceUclPlayoffToCompletion({
        ucl: state.season.ucl,
        uclPlayerStats: state.season.uclPlayerStats,
        conditionMap: workingConditions,
        excludeIds,
        ownedIds,
        onStepComplete: (stepUcl, stepStats) => {
          const stepOdds = appendUclAndBallonDorOddsSnapshots({
            season: state.season!,
            uclOverride: stepUcl,
            uclPlayerStatsOverride: stepStats,
            prevUclHistory: poUclOddsHist,
            prevBallonHistory: poBallonOddsHist,
            userStarters: state.starters,
            userBench: state.bench,
          });
          poUclOddsHist = stepOdds.uclTitleOddsHistory;
          poBallonOddsHist = stepOdds.ballonDorOddsHistory;
        },
      });
      return {
        ...state,
        season: {
          ...state.season,
          nextMatchTactic: null,
          ucl: res.ucl,
          uclPlayerStats: res.uclPlayerStats,
          uclTitleOddsHistory: poUclOddsHist,
          ballonDorOddsHistory: poBallonOddsHist,
          playerConditions: workingConditions,
        },
      };
    }

    case 'SIMULATE_UCL_TO_END': {
      if (state.phase !== 'ucl' || !state.season || !state.season.ucl) {
        return state;
      }
      if (
        state.season.transferMarket.isOpen ||
        state.season.liveHalftime ||
        Boolean(state.season.managerEvents?.activeEvent) ||
        Boolean(state.season.managerEvents?.lastResolution)
      ) {
        return state;
      }

      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const activeTactic = resolveSkipMatchTactic(
        state.season,
        state.formation,
        state.manager.traitId,
      );
      const workingConditions: PlayerConditionMap = {
        ...state.season.playerConditions,
      };
      const { ownedIds, excludeIds } = buildUserExclusionSets(
        filledStarters,
        filledBench,
        state.season.departedPlayerIds,
      );
      const readSide = (starters: Player[]) =>
        computeUserChemAndRatings({
          userClubName: state.userClub.name,
          formation: state.formation,
          starters,
          tactic: activeTactic,
          managerTraitId: state.manager.traitId,
          season: state.season,
        });
      const { ratings } = readSide(filledStarters);
      const syncedUcl = {
        ...state.season.ucl,
        clubs: state.season.ucl.clubs.map((c) =>
          c.id === USER_CLUB_ID
            ? {
                ...c,
                formation: state.formation,
                defaultTactic: state.season!.defaultTactic,
                att: ratings.att,
                mid: ratings.mid,
                def: ratings.def,
              }
            : c,
        ),
      };

      let endUclOddsHist = state.season.uclTitleOddsHistory ?? [];
      let endBallonOddsHist = state.season.ballonDorOddsHistory ?? [];
      if (endUclOddsHist.length === 0 || endBallonOddsHist.length === 0) {
        const initOdds = appendUclAndBallonDorOddsSnapshots({
          season: state.season,
          uclOverride: syncedUcl,
          uclPlayerStatsOverride: state.season.uclPlayerStats,
          prevUclHistory: endUclOddsHist,
          prevBallonHistory: endBallonOddsHist,
          userStarters: state.starters,
          userBench: state.bench,
        });
        endUclOddsHist = initOdds.uclTitleOddsHistory;
        endBallonOddsHist = initOdds.ballonDorOddsHistory;
      }

      const stopAtSpotlight = Boolean(action.payload?.stopAtSpotlight);
      const isStoryMode = Boolean(state.storyMode);
      let nextTrackers = state.season.achievementTrackers;
      let rollingSeason: SeasonState = { ...state.season, nextMatchTactic: null };
      let rollingStarters = state.starters;
      let rollingBench = state.bench;
      const run = playUclRun({
        ucl: syncedUcl,
        uclPlayerStats: state.season.uclPlayerStats,
        conditions: workingConditions,
        sideFor: (conditions) =>
          resolveMatchdaySide({
            starters: rollingStarters,
            bench: rollingBench,
            conditionMap: conditions,
            formation: state.formation,
            managerTraitId: state.manager.traitId,
            playerTactics: state.playerTactics,
          }),
        simulate: ({ ucl, uclPlayerStats, side, conditions, onStepComplete }) => {
          const { chem, ratings: sideRatings, staffCoachId } = readSide(side.starters);
          return simulateUclToCompletion({
            ucl,
            uclPlayerStats,
            conditionMap: conditions,
            excludeIds,
            ownedIds,
            onStepComplete,
            shouldStopBeforeMatch: stopAtSpotlight
              ? (stepUcl) =>
                  shouldBlockSkipForSpotlight(
                    evaluateNextUpcomingSpotlightForState({
                      phase: 'ucl',
                      season: state.season,
                      dynasty: state.dynasty,
                      starters: state.starters,
                      bench: state.bench,
                      isStoryMode,
                      uclOverride: stepUcl,
                    }),
                    { isStoryMode },
                  )
              : undefined,
            userContext: {
              userClubId: USER_CLUB_ID,
              starters: applyConditionToPlayers(
                side.starters,
                conditions,
                rollingSeason.managerEvents?.teamMorale ?? 0,
              ),
              bench: side.fitBench,
              formation: state.formation,
              tactic: activeTactic,
              chemistry: chem.total,
              ratings: sideRatings,
              slotSynergies: chem.slotSynergies,
              managerTraitId: state.manager.traitId,
              staffCoachId,
              competition: 'ucl',
              allowAutoSubs: true,
              playerTactics: side.playerTactics,
              teamStyle: state.teamStyle,
              roleFamiliarity: state.season!.roleFamiliarity,
              focusedDevelopmentPlayerIds: state.season!.focusedDevelopmentPlayerIds,
            },
          });
        },
        settleMatch: (match, side, conditions, view) => {
          nextTrackers = updateTrackersForUserMatch(nextTrackers, match);
          rollingSeason = withUclRunView(rollingSeason, state.season!, view, conditions);
          const post = applyPostUserMatchConditionAndEvents({
            season: rollingSeason,
            workingConditions: conditions,
            formation: state.formation,
            tactic: activeTactic,
            managerTraitId: state.manager.traitId,
            starters: applyAwakenedPlayersToSlots(side.starterSlots, rollingSeason.awakenedPlayers),
            bench: applyAwakenedPlayersToSlots(side.benchSlots, rollingSeason.awakenedPlayers),
            savedStarters: rollingStarters,
            userMatchResult: match,
            competition: 'ucl',
            round: match.round,
            isShortRest: true,
            teamName: state.userClub.name,
            managerName: state.manager.name,
            allowEventTrigger: false,
            playerTactics: state.playerTactics,
          });
          rollingSeason = mergePostMatchUpdatesToSeason(rollingSeason, post);
          rollingStarters = applyAwakenedPlayersToSlots(
            rollingStarters,
            rollingSeason.awakenedPlayers,
          );
          rollingBench = applyAwakenedPlayersToSlots(
            rollingBench,
            rollingSeason.awakenedPlayers,
          );
          return post.playerConditions;
        },
        onStepKept: (stepUcl, stepStats) => {
          const stepOdds = appendUclAndBallonDorOddsSnapshots({
            season: state.season!,
            uclOverride: stepUcl,
            uclPlayerStatsOverride: stepStats,
            prevUclHistory: endUclOddsHist,
            prevBallonHistory: endBallonOddsHist,
            userStarters: state.starters,
            userBench: state.bench,
          });
          endUclOddsHist = stepOdds.uclTitleOddsHistory;
          endBallonOddsHist = stepOdds.ballonDorOddsHistory;
        },
      });
      rollingSeason = noteInjuryCovers(
        {
          ...withUclRunView(rollingSeason, state.season, run, run.conditions),
          uclTitleOddsHistory: endUclOddsHist,
          ballonDorOddsHistory: endBallonOddsHist,
        },
        run.covers,
        state.formation,
      );

      return {
        ...state,
        starters: rollingStarters,
        bench: rollingBench,
        season: {
          ...rollingSeason,
          achievementTrackers: nextTrackers,
        },
      };
    }

    case 'SKIP_UCL_TO_FINAL_SUMMARY': {
      if (!state.season) return state;
      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const activeTactic = state.season.defaultTactic;
      const readSide = (starters: Player[]) =>
        computeUserChemAndRatings({
          userClubName: state.userClub.name,
          formation: state.formation,
          starters,
          tactic: activeTactic,
          managerTraitId: state.manager.traitId,
          season: state.season,
        });
      const { ratings } = readSide(filledStarters);
      const userClubEntry = buildUserClubEntry(
        state.userClub,
        state.formation,
        activeTactic,
        filledStarters,
        ratings,
      );
      const { ownedIds, excludeIds } = buildUserExclusionSets(
        filledStarters,
        filledBench,
        state.season.departedPlayerIds,
      );

      // Story Mode defense-in-depth: never spawn modern 2026-27 36-team Swiss UCL
      if (state.storyMode && !state.storyMode.hasUcl) {
        return {
          ...state,
          phase: 'season_end',
          season: {
            ...state.season,
            liveHalftime: null,
            transferMarket: createClosedTransferState(
              state.season.transferMarket.completedWindows,
              state.season.transferMarket.history,
              state.season.transferMarket.tradeHistory ?? [],
            ),
          },
        };
      }

      const userRank = getUserRank(state.season.standings, USER_CLUB_ID);
      const userParticipatesInUcl = state.storyMode
        ? Boolean(state.storyMode.hasUcl)
        : userRank <= 4;

      let init: {
        ucl: NonNullable<SeasonState['ucl']>;
        uclPlayerStats: Record<string, PlayerSeasonStats>;
      };
      if (state.season.ucl) {
        init = {
          ucl: state.season.ucl,
          uclPlayerStats: state.season.uclPlayerStats,
        };
      } else if (state.storyMode?.uclR16Prepared) {
        const prep = state.storyMode.uclR16Prepared;
        const mergedAiRosters: Record<string, Player[]> = { ...prep.aiRosters };
        for (const c of prep.clubs) {
          if (c.id !== USER_CLUB_ID && state.season.aiRosters[c.id]) {
            mergedAiRosters[c.id] = state.season.aiRosters[c.id];
          }
        }
        init = createStoryUclR16State({
          seasonLabel: prep.seasonLabel,
          userClub: userClubEntry,
          userSquad: [...filledStarters, ...filledBench],
          clubs: prep.clubs,
          aiRosters: mergedAiRosters,
          pairings: prep.pairings,
          originLabels: prep.originLabels,
          excludeIds,
          ownedIds,
          startWithSpecialTransfer: false,
        });
      } else {
        init = createUclTournamentState({
          userLeagueId: state.season.leagueId,
          userClub: userClubEntry,
          userSquad: [...filledStarters, ...filledBench],
          userLeagueClubs: state.season.clubs,
          userLeagueStandings: state.season.standings,
          userAiRosters: state.season.aiRosters,
          otherLeagues: state.season.otherLeagues,
          excludeIds,
          ownedIds,
          userParticipated: userRank <= 4,
          externalRostersOverride: hydrateDynastyExternalRosters(
            state.dynasty?.uclExternalRosters,
          ),
        });
      }

      let skipUclOddsHist = state.season.uclTitleOddsHistory ?? [];
      let skipBallonOddsHist = state.season.ballonDorOddsHistory ?? [];
      if (skipUclOddsHist.length === 0 || skipBallonOddsHist.length === 0) {
        const initOdds = appendUclAndBallonDorOddsSnapshots({
          season: state.season,
          uclOverride: init.ucl,
          uclPlayerStatsOverride: init.uclPlayerStats,
          prevUclHistory: skipUclOddsHist,
          prevBallonHistory: skipBallonOddsHist,
          userStarters: state.starters,
          userBench: state.bench,
        });
        skipUclOddsHist = initOdds.uclTitleOddsHistory;
        skipBallonOddsHist = initOdds.ballonDorOddsHistory;
      }

      let nextTrackers = state.season.achievementTrackers;
      let rollingSeason: SeasonState = { ...state.season, nextMatchTactic: null };
      let rollingStarters = state.starters;
      let rollingBench = state.bench;
      const run = init.ucl.completed
        ? null
        : playUclRun({
            ucl: withFitUclRosters(init.ucl, state.season.playerConditions, excludeIds, ownedIds),
            uclPlayerStats: init.uclPlayerStats,
            conditions: { ...state.season.playerConditions },
            sideFor: (conditions) =>
              resolveMatchdaySide({
                starters: rollingStarters,
                bench: rollingBench,
                conditionMap: conditions,
                formation: state.formation,
                managerTraitId: state.manager.traitId,
                playerTactics: state.playerTactics,
              }),
            simulate: ({ ucl, uclPlayerStats, side, onStepComplete }) => {
              const { chem, ratings: sideRatings, staffCoachId } = readSide(side.starters);
              return simulateUclToCompletion({
                ucl,
                uclPlayerStats,
                excludeIds,
                ownedIds,
                onStepComplete,
                userContext: userParticipatesInUcl
                  ? {
                      userClubId: USER_CLUB_ID,
                      starters: side.starters,
                      bench: side.fitBench,
                      formation: state.formation,
                      tactic: activeTactic,
                      chemistry: chem.total,
                      ratings: sideRatings,
                      slotSynergies: chem.slotSynergies,
                      managerTraitId: state.manager.traitId,
                      staffCoachId,
                      allowAutoSubs: true,
                      playerTactics: side.playerTactics,
                      teamStyle: state.teamStyle,
                      roleFamiliarity: state.season!.roleFamiliarity,
                      focusedDevelopmentPlayerIds: state.season!.focusedDevelopmentPlayerIds,
                    }
                  : undefined,
              });
            },
            settleMatch: (match, side, conditions, view) => {
              nextTrackers = updateTrackersForUserMatch(nextTrackers, match);
              rollingSeason = withUclRunView(rollingSeason, state.season!, view, conditions);
              const post = applyPostUserMatchConditionAndEvents({
                season: rollingSeason,
                workingConditions: conditions,
                formation: state.formation,
                tactic: activeTactic,
                managerTraitId: state.manager.traitId,
                starters: applyAwakenedPlayersToSlots(side.starterSlots, rollingSeason.awakenedPlayers),
                bench: applyAwakenedPlayersToSlots(side.benchSlots, rollingSeason.awakenedPlayers),
                savedStarters: rollingStarters,
                userMatchResult: match,
                competition: 'ucl',
                round: match.round,
                isShortRest: true,
                teamName: state.userClub.name,
                managerName: state.manager.name,
                allowEventTrigger: false,
                playerTactics: state.playerTactics,
              });
              rollingSeason = mergePostMatchUpdatesToSeason(rollingSeason, post);
              rollingStarters = applyAwakenedPlayersToSlots(
                rollingStarters,
                rollingSeason.awakenedPlayers,
              );
              rollingBench = applyAwakenedPlayersToSlots(
                rollingBench,
                rollingSeason.awakenedPlayers,
              );
              return post.playerConditions;
            },
            onStepKept: (stepUcl, stepStats) => {
              const stepOdds = appendUclAndBallonDorOddsSnapshots({
                season: state.season!,
                uclOverride: stepUcl,
                uclPlayerStatsOverride: stepStats,
                prevUclHistory: skipUclOddsHist,
                prevBallonHistory: skipBallonOddsHist,
                userStarters: state.starters,
                userBench: state.bench,
              });
              skipUclOddsHist = stepOdds.uclTitleOddsHistory;
              skipBallonOddsHist = stepOdds.ballonDorOddsHistory;
            },
          });
      const sim: UclRunView = run
        ? { ...run, ucl: { ...run.ucl, aiRosters: init.ucl.aiRosters } }
        : { ucl: init.ucl, uclPlayerStats: init.uclPlayerStats, userMatches: [] };
      rollingSeason = {
        ...withUclRunView(
          rollingSeason,
          state.season,
          sim,
          run ? run.conditions : { ...state.season.playerConditions },
        ),
        lastUserMatch: state.season.lastUserMatch,
        uclTitleOddsHistory: skipUclOddsHist,
        ballonDorOddsHistory: skipBallonOddsHist,
      };

      const globalAwards = computeGlobalSeasonAwards({
        allLeaguePlayerStats: state.season.allPlayerStats,
        cupPlayerStats: state.season.cupPlayerStats,
        uclPlayerStats: sim.uclPlayerStats,
        leagueStandings: state.season.standings,
        cup: state.season.cup,
        ucl: sim.ucl,
        otherLeagues: state.season.otherLeagues,
        userLeagueId: state.season.leagueId,
        excludeIds,
      });

      const updated: GameState = {
        ...state,
        starters: rollingStarters,
        bench: rollingBench,
        phase: 'season_end',
        season: {
          ...rollingSeason,
          achievementTrackers: nextTrackers,
          globalAwards,
          liveHalftime: null,
          transferMarket: createClosedTransferState(
            state.season.transferMarket.completedWindows,
            state.season.transferMarket.history,
            state.season.transferMarket.tradeHistory ?? [],
          ),
        },
      };
      return {
        ...updated,
        season: updated.season
          ? {
              ...updated.season,
              seasonScore: computeSeasonScoreFromState(updated),
            }
          : null,
      };
    }

    case 'FINISH_UCL_TO_SUMMARY': {
      if (!state.season) return state;
      const filledStarters = state.starters.filter((p): p is Player => p !== null);
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      const { ownedIds, excludeIds } = buildUserExclusionSets(
        filledStarters,
        filledBench,
        state.season.departedPlayerIds,
      );

      // Guarantee UCL is fully completed before computing Ballon d'Or & entering final summary
      let finalUcl = state.season.ucl;
      let finalUclStats = state.season.uclPlayerStats;
      let extraUserMatches: MatchResult[] = [];
      let nextTrackers = state.season.achievementTrackers;

      if (finalUcl && !finalUcl.completed) {
        const activeTactic = resolveSkipMatchTactic(
          state.season,
          state.formation,
          state.manager.traitId,
        );
        const side = resolveMatchdaySide({
          starters: state.starters,
          bench: state.bench,
          conditionMap: state.season.playerConditions,
          formation: state.formation,
          managerTraitId: state.manager.traitId,
          playerTactics: state.playerTactics,
        });
        const chem = calculateChemistry(
          state.formation,
          side.starters,
          activeTactic,
          state.manager.traitId,
          undefined,
          { userClubName: state.userClub.name },
        );
        const ratings = calculateTeamRatings(
          state.formation,
          side.starters,
          chem.total,
          state.manager.traitId,
          chem.slotSynergies,
          activeTactic,
        );
        const savedAiRosters = finalUcl.aiRosters;
        const sim = simulateUclToCompletion({
          ucl: withFitUclRosters(finalUcl, state.season.playerConditions, excludeIds, ownedIds),
          uclPlayerStats: finalUclStats,
          excludeIds,
          ownedIds,
          userContext:
            finalUcl.userParticipated !== false
              ? {
                  userClubId: USER_CLUB_ID,
                  starters: side.starters,
                  bench: side.fitBench,
                  formation: state.formation,
                  tactic: activeTactic,
                  chemistry: chem.total,
                  ratings,
                  managerTraitId: state.manager.traitId,
                  allowAutoSubs: true,
                  playerTactics: side.playerTactics,
                  teamStyle: state.teamStyle,
                  roleFamiliarity: state.season.roleFamiliarity,
          focusedDevelopmentPlayerIds: state.season.focusedDevelopmentPlayerIds,
                }
              : undefined,
        });
        finalUcl = { ...sim.ucl, aiRosters: savedAiRosters };
        finalUclStats = sim.uclPlayerStats;
        extraUserMatches = sim.newUserMatches;
        for (const m of extraUserMatches) {
          nextTrackers = updateTrackersForUserMatch(nextTrackers, m);
        }
      }

      const globalAwards = computeGlobalSeasonAwards({
        allLeaguePlayerStats: state.season.allPlayerStats,
        cupPlayerStats: state.season.cupPlayerStats,
        uclPlayerStats: finalUclStats,
        leagueStandings: state.season.standings,
        cup: state.season.cup,
        ucl: finalUcl,
        otherLeagues: state.season.otherLeagues,
        userLeagueId: state.season.leagueId,
        excludeIds,
      });

      const updated: GameState = {
        ...state,
        phase: 'season_end',
        season: {
          ...state.season,
          nextMatchTactic: null,
          ucl: finalUcl,
          uclPlayerStats: finalUclStats,
          userUclMatchHistory: [
            ...state.season.userUclMatchHistory,
            ...extraUserMatches,
          ],
          achievementTrackers: nextTrackers,
          globalAwards,
          liveHalftime: null,
          transferMarket: createClosedTransferState(
            state.season.transferMarket.completedWindows,
            state.season.transferMarket.history,
            state.season.transferMarket.tradeHistory ?? [],
          ),
        },
      };
      return {
        ...updated,
        season: updated.season
          ? {
              ...updated.season,
              seasonScore: computeSeasonScoreFromState(updated),
            }
          : null,
      };
    }

    case 'RESOLVE_MANAGER_EVENT': {
      const activeEv = state.season?.managerEvents?.activeEvent;
      if (!activeEv) return state;
      const decided = applyManagerDecision(state, activeEv, action.payload.choiceId);
      if (!decided?.state.season) return state;
      const season = decided.state.season;
      const competition = state.phase === 'ucl' ? ('ucl' as const) : ('league' as const);
      const sceneCue = state.storyMode
        ? null
        : quoteFromRivalScene(season, activeEv, action.payload.choiceId, decided.resolution, {
            season: season.seasonNumber ?? 1,
            competition,
            round: competition === 'ucl' ? computeUclNewsStep(season.ucl) : season.currentRound,
          });
      const resolved: GameState = {
        ...decided.state,
        season: {
          ...season,
          managerEvents: {
            ...season.managerEvents!,
            activeEvent: null,
            lastResolution: decided.resolution,
          },
          ...(season.managerInbox && !state.storyMode
            ? {
                managerInbox: addMomentFollowUp(season.managerInbox, {
                  event: activeEv,
                  resolution: decided.resolution,
                  captainName: findSquadCaptain(state.starters)?.name ?? null,
                  captainId: findSquadCaptain(state.starters)?.id ?? null,
                  coachId: season.staffCoach?.hiredCoachId ?? null,
                  seasonNumber: season.seasonNumber ?? 1,
                  round: competition === 'ucl' ? (season.ucl?.leaguePhaseRound ?? 1) : Math.max(1, season.currentRound),
                  competition,
                  ...(competition === 'ucl' && season.ucl ? { roundLabel: formatUclNewsRoundLabel(season.ucl) } : {}),
                  matchIndex: season.managerInbox.matchIndex ?? season.currentRound,
                }),
              }
            : {}),
        },
      };
      return sceneCue && resolved.season ? printPhoneNews(resolved, resolved.season, sceneCue) : resolved;
    }

    case 'ANSWER_INBOX_MESSAGE': {
      const season = state.season;
      const inbox = season?.managerInbox;
      const item = inbox?.items.find((it) => it.id === action.payload.itemId);
      if (!season || !inbox || !item || item.status !== 'open') return state;
      const event = rebuildInboxEvent(item, {
        starters: state.starters,
        bench: state.bench,
        conditionMap: season.playerConditions ?? {},
        teamName: state.userClub.name,
        managerName: state.manager.name,
      });
      if (!event) return state;
      const decided = applyManagerDecision(
        state,
        event,
        action.payload.choiceId,
        createMatchRng(`${item.id}|${action.payload.choiceId}|${state.userClub.name}`),
      );
      if (!decided?.state.season) return state;
      if (isPhoneStory(item)) {
        // v13.1.0 the words go to the papers as well, and to the match they were about
        const stance = (event.choices.find((c) => c.id === action.payload.choiceId) ?? event.choices[0]).id as PhoneStance;
        const business = decided.state.season.clubBusiness;
        const before = business?.reputation ?? 0;
        const reputation = Math.max(0, Math.min(100, before + (business ? reputationMove(item, stance, decided.resolution) : 0)));
        const isUcl = state.phase === 'ucl';
        const { inbox: answered, cue } = recordStoryAnswer({
          inbox,
          item,
          stance,
          resolution: decided.resolution,
          now: {
            season: season.seasonNumber ?? 1,
            competition: isUcl ? 'ucl' : 'league',
            round: isUcl ? computeUclNewsStep(season.ucl) : season.currentRound,
          },
          reputationDelta: reputation - before,
        });
        return printPhoneNews(
          decided.state,
          {
            ...decided.state.season,
            managerInbox: answered,
            ...(business && reputation !== before ? { clubBusiness: { ...business, reputation } } : {}),
          },
          cue,
        );
      }
      return {
        ...decided.state,
        season: {
          ...decided.state.season,
          managerInbox: recordInboxAnswer(inbox, item.id, decided.resolution),
        },
      };
    }

    case 'MARK_PHONE_READ': {
      const season = state.season;
      if (!season) return state;
      const { ids } = action.payload;
      const inbox = season.managerInbox ? markInboxRead(season.managerInbox, ids) : undefined;
      const clubBusiness = season.clubBusiness ? markBusinessEventsRead(season.clubBusiness, ids) : undefined;
      if (inbox === season.managerInbox && clubBusiness === season.clubBusiness) return state;
      return {
        ...state,
        season: {
          ...season,
          ...(inbox ? { managerInbox: inbox } : {}),
          ...(clubBusiness ? { clubBusiness } : {}),
        },
      };
    }

    case 'DISMISS_MANAGER_EVENT_RESOLUTION': {
      if (!state.season?.managerEvents) return state;
      return {
        ...state,
        season: {
          ...state.season,
          managerEvents: {
            ...state.season.managerEvents,
            lastResolution: null,
          },
        },
      };
    }

    case 'DISMISS_INJURY_ALERTS': {
      if (!state.season) return state;
      const toAdd = action.payload?.autoReturnsToAdd ?? [];
      let nextAutoReturns = state.season.injuryAutoReturns ?? [];
      if (toAdd.length > 0) {
        const byId = new Map<string, InjuryAutoReturnEntry>();
        for (const e of nextAutoReturns) byId.set(e.injuredPlayerId, e);
        for (const e of toAdd) byId.set(e.injuredPlayerId, e);
        nextAutoReturns = Array.from(byId.values());
      }
      return {
        ...state,
        season: {
          ...state.season,
          pendingInjuryAlerts: [],
          injuryAutoReturns: nextAutoReturns,
        },
      };
    }

    case 'AUTO_REPLACE_INJURED_STARTER': {
      if (!state.season) return state;
      const { starterSlotIndex, benchIndex, playerId } = action.payload;
      const nextStarters = [...state.starters];
      const nextBench = [...state.bench];
      let nextAutoReturns = state.season.injuryAutoReturns ?? [];
      if (
        starterSlotIndex >= 0 &&
        starterSlotIndex < nextStarters.length &&
        benchIndex >= 0 &&
        benchIndex < nextBench.length
      ) {
        const injuredPlayer = nextStarters[starterSlotIndex];
        const replacement = nextBench[benchIndex];
        if (replacement) {
          nextStarters[starterSlotIndex] = replacement;
          nextBench[benchIndex] = injuredPlayer;
          if (injuredPlayer && injuredPlayer.id === playerId) {
            const byId = new Map<string, InjuryAutoReturnEntry>();
            for (const e of nextAutoReturns) byId.set(e.injuredPlayerId, e);
            byId.set(injuredPlayer.id, {
              injuredPlayerId: injuredPlayer.id,
              injuredPlayerName: injuredPlayer.name,
              originalSlotIndex: starterSlotIndex,
              replacementPlayerId: replacement.id,
            });
            nextAutoReturns = Array.from(byId.values());
          }
        }
      }
      const remainingAlerts = (state.season.pendingInjuryAlerts ?? []).filter(
        (a) => a.playerId !== playerId,
      );
      return {
        ...state,
        starters: nextStarters,
        bench: nextBench,
        season: {
          ...state.season,
          pendingInjuryAlerts: remainingAlerts,
          injuryAutoReturns: nextAutoReturns,
        },
      };
    }

    case 'DISMISS_INJURY_RETURN_TOAST': {
      if (!state.season) return state;
      const targetId = action.payload?.id;
      const nextToasts = targetId
        ? (state.season.injuryReturnToasts ?? []).filter((t) => t.id !== targetId)
        : [];
      return {
        ...state,
        season: {
          ...state.season,
          injuryReturnToasts: nextToasts,
        },
      };
    }

    case 'DISMISS_ROLE_PLAYSTYLE_TOAST': {
      if (!state.season) return state;
      const targetId = action.payload?.id;
      const nextToasts = targetId
        ? (state.season.pendingRolePlaystyleToasts ?? []).filter((t) => t.id !== targetId)
        : [];
      return {
        ...state,
        season: {
          ...state.season,
          pendingRolePlaystyleToasts: nextToasts,
        },
      };
    }

    case 'MARK_LEGACY_ARCHIVED': {
      if (!state.season) return state;
      return {
        ...state,
        season: {
          ...state.season,
          legacyArchived: true,
          seasonScore:
            state.season.seasonScore ?? computeSeasonScoreFromState(state),
        },
      };
    }

    case 'ENTER_DYNASTY_OFFSEASON': {
      const hydratedState = state.dynasty?.uclExternalRosters
        ? {
            ...state,
            dynasty: {
              ...state.dynasty,
              uclExternalRosters: hydrateDynastyExternalRosters(
                state.dynasty.uclExternalRosters,
              ),
            },
          }
        : state;
      return handleEnterDynastyOffseason(hydratedState);
    }

    case 'OFFSEASON_SET_STEP': {
      return handleOffseasonSetStep(state, action.payload.step);
    }

    case 'OFFSEASON_DECIDE_CLASSIC': {
      return handleOffseasonDecideClassic(
        state,
        action.payload.playerId,
        action.payload.decision,
      );
    }

    case 'OFFSEASON_DECIDE_EXPIRING_CONTRACT': {
      return handleOffseasonDecideExpiringContract(
        state,
        action.payload.playerId,
        action.payload.decision,
      );
    }

    case 'OFFSEASON_DECIDE_BIG_CLUB_BID': {
      return handleOffseasonDecideBigClubBid(
        state,
        action.payload.bidId,
        action.payload.decision,
      );
    }

    case 'OFFSEASON_MARK_PLAYER_LISTED': {
      return handleOffseasonMarkPlayerListed(state, action.payload.playerId);
    }

    case 'OFFSEASON_SELL_LISTED_PLAYER': {
      return handleOffseasonSellListedPlayer(state, action.payload);
    }

    case 'OFFSEASON_SELECT_STAFF_COACH': {
      return handleOffseasonSelectStaffCoach(state, action.payload.coachId);
    }

    case 'OFFSEASON_DECIDE_YOUTH': {
      return handleOffseasonDecideYouth(
        state,
        action.payload.candidatePlayerId,
        action.payload.releasePlayerId,
      );
    }

    case 'OFFSEASON_SPIN_SUMMER_CLUBS': {
      return handleOffseasonSpinSummerClubs(
        state,
        action.payload?.preferredPosition,
      );
    }

    case 'OFFSEASON_SIGN_BOSMAN': {
      return handleOffseasonSignBosman(
        state,
        action.payload.bosmanTargetId,
        action.payload.releasePlayerId,
      );
    }

    case 'OFFSEASON_TRIGGER_BUYOUT': {
      return handleOffseasonTriggerBuyout(
        state,
        action.payload.buyoutTargetId,
        action.payload.releasePlayerId,
      );
    }

    case 'OFFSEASON_ATTEMPT_CASH_SIGNING': {
      return handleOffseasonAttemptCashSigning(
        state,
        action.payload.targetPlayerId,
        action.payload.extraCashOfferM ?? 0,
      );
    }

    case 'OFFSEASON_ATTEMPT_SUMMER_TRADE': {
      return handleOffseasonAttemptSummerTrade(state, action.payload);
    }

    case 'OFFSEASON_RESOLVE_HIJACK': {
      return handleOffseasonResolveHijack(state, action.payload.matchBid);
    }

    case 'OFFSEASON_EMERGENCY_FILL': {
      return handleOffseasonEmergencyFill(state);
    }

    case 'START_NEXT_DYNASTY_SEASON': {
      return handleStartNextDynastySeason(state);
    }

    case 'MARK_DYNASTY_ARCHIVED': {
      if (!state.dynasty) return state;
      return {
        ...state,
        dynasty: {
          ...state.dynasty,
          dynastyArchived: true,
        },
      };
    }

    case 'TRANSFER_RESOLVE_HIJACK': {
      if (!state.season || !state.season.transferMarket.pendingHijack) return state;
      const tm = state.season.transferMarket;
      const hijack = tm.pendingHijack!;
      const availableCashM = state.season.budgetState?.transferCashM ?? 0;

      const userOwnedIdsNow = new Set<string>(
        [...state.starters, ...state.bench]
          .filter((p): p is Player => p !== null)
          .map((p) => p.id),
      );
      const allExcludedIds = new Set<string>([
        ...userOwnedIdsNow,
        ...(state.season.departedPlayerIds ?? []),
        ...(state.dynasty?.retiredPlayerIds ?? []),
      ]);

      if (action.payload.matchBid) {
        const totalCostM = hijack.originalCashOfferM + hijack.matchCashRequiredM;
        if (availableCashM < totalCostM) return state;
        const outPlayerId = hijack.userSentPlayerIds[0];
        const sIdx = state.starters.findIndex((p) => p?.id === outPlayerId);
        const bIdx = state.bench.findIndex((p) => p?.id === outPlayerId);
        const outSlot: { area: 'starter' | 'bench'; index: number } | null =
          sIdx !== -1
            ? { area: 'starter', index: sIdx }
            : bIdx !== -1
              ? { area: 'bench', index: bIdx }
              : null;
        const outPlayer =
          sIdx !== -1 ? state.starters[sIdx] : bIdx !== -1 ? state.bench[bIdx] : null;
        if (!outPlayer || !outSlot) return state;

        // Locate selling club so we can execute a 100% bidirectional trade across all leagues + UCL + TM UI
        const sellingLeagueIdTyped =
          hijack.sellingLeagueId !== 'LEGEND' ? hijack.sellingLeagueId : null;
        const sellingClub =
          (sellingLeagueIdTyped === state.season.leagueId
            ? state.season.clubs.find((c) => c.name === hijack.sellingClubName)
            : sellingLeagueIdTyped
              ? state.season.otherLeagues?.[sellingLeagueIdTyped]?.clubs.find(
                  (c) => c.name === hijack.sellingClubName,
                )
              : undefined) ??
          state.season.clubs.find((c) => c.name === hijack.sellingClubName) ??
          Object.values(state.season.otherLeagues ?? {})
            .flatMap((ol) => ol?.clubs ?? [])
            .find((c) => c.name === hijack.sellingClubName) ??
          tm.rolledClubs.find((r) => r.club?.name === hijack.sellingClubName)?.club ??
          null;

        if (sellingClub && sellingLeagueIdTyped) {
          const traded = executeBidirectionalTrade({
            state: {
              ...state,
              season: {
                ...state.season,
                transferMarket: {
                  ...tm,
                  pendingHijack: null,
                },
              },
            },
            partnerClub: sellingClub,
            partnerLeagueId: sellingLeagueIdTyped,
            userSentSlots: [outSlot],
            aiTargetPlayers: [hijack.targetPlayer],
            aiFillerPlayers: [],
            acceptanceChance: 100,
            gmReaction: `${sellingClub.shortName} 단장: "맞불 제안을 수락합니다! ${hijack.targetPlayer.name}의 행선지는 ${state.userClub.name}입니다."`,
            isIncomingOffer: false,
            nextAttempts: tm.attemptsRemaining,
            cashOfferM: totalCostM,
          });
          if (traded.season) {
            return {
              ...traded,
              season: {
                ...traded.season,
                transferMarket: {
                  ...traded.season.transferMarket,
                  pendingHijack: null,
                  lastOfferResult: traded.season.transferMarket.lastOfferResult
                    ? {
                        ...traded.season.transferMarket.lastOfferResult,
                        message: `${josa(hijack.hijackingClub.name, '을/를')} 제치고 ${josa(hijack.targetPlayer.name, '을/를')} 데려왔습니다. 총 €${totalCostM}M`,
                      }
                    : null,
                },
              },
            };
          }
        }

        // Fallback if selling club was an external/non-Big-5 club: scrub globally across all leagues + UCL + TM UI
        const signedPlayer: Player = {
          ...hijack.targetPlayer,
          club: state.userClub.name,
          leagueId: state.season.leagueId,
          formerClubs: appendFormerClubOnTransfer(
            hijack.targetPlayer,
            state.userClub.name,
          ),
        };
        const nextStarters = state.starters.map((p, idx) =>
          idx === sIdx ? signedPlayer : p,
        );
        const nextBench = state.bench.map((p, idx) =>
          idx === bIdx ? signedPlayer : p,
        );
        const nextOwnedIds = new Set<string>(
          [...nextStarters, ...nextBench]
            .filter((p): p is Player => p !== null)
            .map((p) => p.id),
        );
        const nextDepartedIds = Array.from(
          new Set([
            ...(state.season.departedPlayerIds ?? []),
            signedPlayer.id,
            outPlayer.id,
          ]),
        );
        const scrubbedSeason = removePlayerFromSellingAiClub({
          season: state.season,
          playerId: signedPlayer.id,
          excludeIds: new Set([
            ...nextOwnedIds,
            ...nextDepartedIds,
            ...(state.dynasty?.retiredPlayerIds ?? []),
          ]),
        });
        const nextRolledClubs = tm.rolledClubs.map((offer) => ({
          ...offer,
          squad: offer.squad.filter((t) => t.player.id !== signedPlayer.id),
        }));
        const nextIncomingOffers = (tm.incomingOffers ?? []).map((off) =>
          off.status === 'pending' &&
          (off.aiOffersPlayers.some((p) => p.id === signedPlayer.id) ||
            off.userRequestedPlayers.some((p) => p.id === outPlayer.id))
            ? { ...off, status: 'rejected' as const }
            : off,
        );
        const adaptCount = tm.isUclSpecial
          ? UCL_TRANSFER_ADAPTATION_MATCHES
          : REGULAR_TRANSFER_ADAPTATION_MATCHES;

        return {
          ...state,
          starters: nextStarters,
          bench: nextBench,
          season: {
            ...scrubbedSeason,
            departedPlayerIds: nextDepartedIds,
            budgetState: deductTransferCash(scrubbedSeason.budgetState, totalCostM),
            playerAdaptationMatches: {
              ...scrubbedSeason.playerAdaptationMatches,
              [signedPlayer.id]: adaptCount,
            },
            transferMarket: {
              ...tm,
              pendingHijack: null,
              rolledClubs: nextRolledClubs,
              incomingOffers: nextIncomingOffers,
              signedPlayerIds: [...tm.signedPlayerIds, signedPlayer.id],
              lastOfferResult: {
                success: true,
                isTrade: true,
                targetPlayer: signedPlayer,
                outPlayer,
                sentPlayers: [outPlayer],
                receivedPlayers: [signedPlayer],
                probability: 100,
                marketValueM: totalCostM,
                message: `${josa(hijack.hijackingClub.name, '을/를')} 제치고 ${josa(signedPlayer.name, '을/를')} 데려왔습니다. 총 €${totalCostM}M`,
              },
            },
          },
        };
      }

      // Withdrawn: scrub player from selling club across ALL leagues + UCL, then transfer into hijackingClub!
      const nextSeasonWithRival = addPlayerToAiClubRoster({
        season: state.season,
        targetClub: hijack.hijackingClub,
        targetLeagueId: hijack.hijackingLeagueId,
        player: hijack.targetPlayer,
        excludeIds: allExcludedIds,
      });

      const hijackedId = hijack.targetPlayer.id;
      const nextDepartedIds = Array.from(
        new Set([...(nextSeasonWithRival.departedPlayerIds ?? []), hijackedId]),
      );

      // Scrub hijacked player immediately from open Transfer Market rolledClubs AND pending incomingOffers
      const nextRolledClubs = tm.rolledClubs.map((offer) => {
        if (offer.isLegendSlot || !offer.club || offer.leagueId === 'LEGEND') {
          return offer;
        }
        const hadPlayer = offer.squad.some((t) => t.player.id === hijackedId);
        const isSellingOrHijacking =
          offer.club.name === hijack.sellingClubName ||
          offer.club.id === hijack.hijackingClub.id;
        if (!hadPlayer && !isSellingOrHijacking) return offer;
        const liveRoster =
          offer.leagueId === nextSeasonWithRival.leagueId
            ? nextSeasonWithRival.aiRosters[offer.club.id]
            : nextSeasonWithRival.otherLeagues?.[offer.leagueId]?.aiRosters?.[
                offer.club.id
              ];
        if (liveRoster) {
          const rebuiltSquad = buildTransferClubSquad({
            club: offer.club,
            leagueId: offer.leagueId,
            ownedIds: userOwnedIdsNow,
            excludeIds: new Set([...allExcludedIds, ...nextDepartedIds]),
            aiRoster: liveRoster,
            clubRank: offer.clubRank,
            leagueSize: offer.leagueSize,
            currentRound: nextSeasonWithRival.currentRound,
            totalRounds: nextSeasonWithRival.totalRounds,
            windowIndex: tm.windowIndex,
            userRank: getUserRank(nextSeasonWithRival.standings, USER_CLUB_ID),
            userLeagueSize: nextSeasonWithRival.standings.length || 20,
            allPlayerStats: nextSeasonWithRival.allPlayerStats,
            isUserLeague: offer.leagueId === nextSeasonWithRival.leagueId,
            championBonusActive: Boolean(tm.championBonusActive),
            strictRosterOnly: Boolean(state.storyMode),
          });
          return {
            ...offer,
            squad: rebuiltSquad,
            clubNeeds: analyzeClubPositionNeeds(rebuiltSquad.map((s) => s.player)),
          };
        }
        return {
          ...offer,
          squad: offer.squad.filter((t) => t.player.id !== hijackedId),
        };
      });

      const nextIncomingOffers = (tm.incomingOffers ?? []).map((off) =>
        off.status === 'pending' &&
        off.aiOffersPlayers.some((p) => p.id === hijackedId)
          ? { ...off, status: 'rejected' as const }
          : off,
      );

      const hijackWorldLog: AiOffseasonTransferLog = {
        playerId: hijack.targetPlayer.id,
        playerName: hijack.targetPlayer.name,
        ovr: hijack.targetPlayer.ovr,
        age: getPlayerAge(hijack.targetPlayer),
        position: hijack.targetPlayer.position,
        fromClubName: hijack.sellingClubName,
        toClubName: hijack.hijackingClub.name,
        leagueId: hijack.hijackingLeagueId,
        feeM: hijack.originalCashOfferM + hijack.matchCashRequiredM,
        round: nextSeasonWithRival.currentRound,
        seasonNumber: nextSeasonWithRival.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1,
        occurredPhase: 'mid_season',
        occurredRound: nextSeasonWithRival.currentRound,
      };
      const nextWorldLogs = [
        hijackWorldLog,
        ...(nextSeasonWithRival.worldTransferLogs ?? []),
      ].slice(0, 14);
      const nextDynasty = state.dynasty
        ? {
            ...state.dynasty,
            recentWorldTransfers: [
              hijackWorldLog,
              ...(state.dynasty.recentWorldTransfers ?? []),
            ].slice(0, 14),
          }
        : state.dynasty;

      return {
        ...state,
        ...(nextDynasty !== state.dynasty ? { dynasty: nextDynasty } : {}),
        season: {
          ...nextSeasonWithRival,
          departedPlayerIds: nextDepartedIds,
          worldTransferLogs: nextWorldLogs,
          transferMarket: {
            ...tm,
            pendingHijack: null,
            rolledClubs: nextRolledClubs,
            incomingOffers: nextIncomingOffers,
            attemptedPlayerIds: [...tm.attemptedPlayerIds, hijackedId],
            lastOfferResult: {
              success: false,
              isTrade: true,
              targetPlayer: hijack.targetPlayer,
              outPlayer: hijack.targetPlayer,
              probability: 0,
              marketValueM: hijack.matchCashRequiredM,
              message: `${josa(hijack.targetPlayer.name, '이/가')} ${josa(hijack.hijackingClub.name, '을/를')} 택했습니다.`,
            },
          },
        },
      };
    }

    case 'MARK_NEWS_READ': {
      if (!state.season?.newsFeed) return state;
      if (state.season.newsFeed.unreadCount === 0) return state;
      return {
        ...state,
        season: {
          ...state.season,
          newsFeed: {
            ...state.season.newsFeed,
            unreadCount: 0,
          },
        },
      };
    }

    case 'REFRESH_ROUND_NEWS': {
      if (!state.season || state.storyMode) return state;
      const s = state.season;
      const isUcl =
        (state.phase === 'ucl' || (state.phase === 'season_end' && Boolean(s.ucl?.completed))) &&
        Boolean(s.ucl) &&
        // v12.91.0: a Champions League without us is not our round (it was reported as one)
        s.ucl?.userParticipated !== false;
      const roundNum = isUcl ? computeUclNewsStep(s.ucl) : s.currentRound;
      if (roundNum <= 0) return state;
      const comp: 'league' | 'cup' | 'ucl' = isUcl ? 'ucl' : 'league';
      const worldMoves =
        s.worldTransferLogs && s.worldTransferLogs.length > 0
          ? s.worldTransferLogs
          : state.dynasty?.recentWorldTransfers ??
            state.dynasty?.offseason?.agingReport?.aiTransfers ??
            [];
      const betrayals =
        s.rivalBetrayalEvents && s.rivalBetrayalEvents.length > 0
          ? s.rivalBetrayalEvents
          : state.dynasty?.rivalBetrayalEvents ?? [];
      const newsSeasonNumber = s.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1;
      // v11.3.0: a Domestic Cup result must never be reported as a league round result
      const contextMatch = isUcl
        ? s.userUclMatchHistory[s.userUclMatchHistory.length - 1] ??
          (s.lastUserMatch?.competition === 'ucl' ? s.lastUserMatch : null)
        : s.lastUserMatch?.competition === 'cup'
          ? s.userMatchHistory[s.userMatchHistory.length - 1] ?? null
          : s.lastUserMatch;
      // v12.91.0: the tactic and formation the match was played with, not the ones picked for the next one
      const ourSide = contextMatch
        ? contextMatch.homeTeamId === USER_CLUB_ID
          ? { tactic: contextMatch.homeTactic, formation: contextMatch.homeFormation }
          : { tactic: contextMatch.awayTactic, formation: contextMatch.awayFormation }
        : null;
      const newsNow = { seasonNumber: newsSeasonNumber, competition: comp, round: roundNum };
      const isWritten = isRoundNewsWritten(s.newsFeed, newsNow);
      if (isWritten && isUcl) return state;
      const roundStory = openRoundStory(state, s, {
        seasonNumber: newsSeasonNumber,
        competition: isUcl ? 'ucl' : 'league',
        round: roundNum,
        match: contextMatch,
        isWritten,
      });
      const stakes = resolveNewsStakes({ season: s, seasonSnapshots: state.dynasty?.seasonSnapshots });
      const liveMatchday = computeSeasonMatchdayRevenue({
        leagueMatches: s.userMatchHistory ?? [],
        cupMatches: s.userCupMatchHistory ?? [],
        uclMatches: s.userUclMatchHistory ?? [],
        clubs: s.clubs,
        standings: s.standings,
        cup: s.cup,
        ucl: s.ucl,
        squad: [...state.starters, ...state.bench],
        allPlayerStats: s.allPlayerStats,
        seasonNumber: newsSeasonNumber,
        commercialTicketDeltaM: s.commercialTicketDeltaM ?? 0,
        seasonTurnoverCount: s.seasonTurnoverCount ?? 0,
        departedCorePlayers: s.departedCorePlayers ?? [],
      });
      const roundFeed = generateRoundNewsFeed({
        prevFeed: s.newsFeed,
        seasonNumber: newsSeasonNumber,
        round: roundNum,
        totalRounds: isUcl ? 8 : s.totalRounds,
        competition: comp,
        leagueId: s.leagueId,
        userClubName: state.userClub.name,
        userClubPrimaryColor: state.userClub.primaryColor,
        formation: ourSide?.formation ?? state.formation,
        activeTactic: ourSide?.tactic ?? s.nextMatchTactic ?? s.defaultTactic,
        starters: state.starters,
        bench: state.bench,
        clubs: isUcl && s.ucl ? s.ucl.clubs : s.clubs,
        aiRosters: isUcl && s.ucl ? s.ucl.aiRosters : s.aiRosters,
        standings: isUcl && s.ucl ? s.ucl.standings : s.standings,
        transferWindows: s.transferWindows,
        completedWindows: s.transferMarket.completedWindows,
        lastUserMatch: contextMatch,
        allPlayerStats: isUcl ? s.uclPlayerStats : s.allPlayerStats,
        tacticalAdaptation: s.tacticalAdaptation,
        exposureStaffCoachId: s.staffCoach?.hiredCoachId ?? null,
        exposureManagerTraitId: state.manager.traitId,
        focusedDevelopmentPlayerIds: s.focusedDevelopmentPlayerIds,
        awakeningProgressByPlayerId: s.awakeningProgressByPlayerId,
        awakeningPremonitions: s.awakeningPremonitions,
        playerAdaptationMatches: s.playerAdaptationMatches,
        recentUserTrades: s.transferMarket.history,
        recentAiTransfers: worldMoves,
        rivalBetrayalEvents: betrayals,
        youthGraduateIds: state.dynasty?.youthGraduateIds ?? [],
        dynastyUsedTemplateIds: state.dynasty?.usedNewsTemplateIds ?? [],
        fixtures: isUcl ? undefined : s.fixtures,
        matchdayBreakdown: liveMatchday,
        pendingCommercialNews: s.pendingCommercialNews ?? [],
        seasonTurnoverCount: s.seasonTurnoverCount ?? 0,
        departedCorePlayers: s.departedCorePlayers ?? [],
        ucl: s.ucl,
        otherLeagues: s.otherLeagues,
        upcomingTransferHints: s.upcomingTransferHints ?? null,
        academyGrowthEvents: s.academyGrowthEvents ?? [],
        recentMarketNewsCues: s.recentMarketNewsCues ?? [],
        faDramaShockHints: s.faDramaShockHints ?? [],
        expiringContractIds: s.expiringContractIds,
        injuredInLastMatch: contextMatch
          ? Object.entries(s.playerConditions ?? {})
              .filter(
                ([, c]) =>
                  c.injury?.occurredRound === contextMatch.round &&
                  (c.injury.occurredCompetition ?? 'league') === (contextMatch.competition ?? 'league'),
              )
              .map(([id]) => id)
          : [],
        ...stakes,
        story: roundStory.input,
      });
      // v11.3.0: Domestic cup stage previews / results / giant killings (each stage covered once)
      const nextFeed = isUcl
        ? roundFeed
        : roundStory.withCupNight(generateCupStageNewsFeed({
            prevFeed: roundFeed,
            seasonNumber: newsSeasonNumber,
            round: roundNum,
            totalRounds: s.totalRounds,
            cup: s.cup,
            userClubName: state.userClub.name,
            userClubPrimaryColor: state.userClub.primaryColor,
            clubs: s.clubs,
            aiRosters: s.aiRosters,
            standings: s.standings,
            squad: [...state.starters, ...state.bench].filter((p): p is Player => p !== null),
            allPlayerStats: s.allPlayerStats,
            dynastyUsedTemplateIds: state.dynasty?.usedNewsTemplateIds ?? [],
          }));
      if (nextFeed === s.newsFeed) return state;
      const newsDeck = roundStory.savedDeck();
      const phoneNewsLeft = roundStory.quotesLeft(nextFeed);
      const publishedTopicKeys = new Set(
        nextFeed.items.map((it) => it.topicKey).filter(Boolean),
      );
      const remainingCommercialNews = (s.pendingCommercialNews ?? []).filter(
        (cue) => !publishedTopicKeys.has(`commercial-${cue.id}`),
      );
      // v11.5.0: flag consumed transfer / rival-move events so they are never reported twice
      const markedWorldLogs = markTransferNewsPublished(
        s.worldTransferLogs,
        nextFeed.publishedTransferNewsKeys,
        getWorldTransferNewsKey,
      );
      const markedBetrayals = markTransferNewsPublished(
        s.rivalBetrayalEvents,
        nextFeed.publishedTransferNewsKeys,
        getRivalBetrayalNewsKey,
      );
      return {
        ...state,
        ...(state.dynasty && nextFeed.usedTemplateIds
          ? {
              dynasty: {
                ...state.dynasty,
                usedNewsTemplateIds: mergeUsedNewsTemplateIds(nextFeed.usedTemplateIds),
                ...(newsDeck ? { newsDeck } : {}),
              },
            }
          : {}),
        season: {
          ...s,
          newsFeed: nextFeed,
          pendingCommercialNews: remainingCommercialNews,
          ...(s.pendingPhoneNews ? { pendingPhoneNews: phoneNewsLeft } : {}),
          ...(markedWorldLogs !== s.worldTransferLogs ? { worldTransferLogs: markedWorldLogs } : {}),
          ...(markedBetrayals !== s.rivalBetrayalEvents ? { rivalBetrayalEvents: markedBetrayals } : {}),
        },
      };
    }

    case 'OPEN_STORY_HUB': {
      return {
        ...state,
        phase: 'story_hub',
      };
    }

    case 'ENTER_STORY_SETUP': {
      const hydrated: HydratedStoryScenario = hydrateStoryScenarioBundle(
        action.payload.bundle,
      );
      const meta = hydrated.meta;
      const paddedBench: (Player | null)[] = [...hydrated.userBench];
      while (paddedBench.length < 7) paddedBench.push(null);
      return {
        ...createInitialState(),
        phase: 'story_setup',
        userClub: { ...meta.clubProfile },
        manager: {
          name: meta.managerName,
          avatar: { ...meta.managerAvatar },
          traitId: meta.managerTraitOptions[0]?.traitId ?? null,
          rerollsRemaining: 0,
          hasSpun: true,
        },
        formation: meta.defaultFormation,
        defaultTactic: meta.defaultTactic,
        starters: hydrated.userStarters.slice(0, 11),
        bench: paddedBench.slice(0, 7),
        storyMode: hydrated.runtimeState,
      };
    }

    case 'SET_STORY_MANAGER_TRAIT': {
      if (!state.storyMode || state.phase !== 'story_setup') return state;
      return {
        ...state,
        manager: {
          ...state.manager,
          traitId: action.payload.traitId,
        },
      };
    }

    case 'START_STORY_SEASON': {
      // v12.77 only from the setup screen: a second tap on [시즌 시작] must not restart a running season
      if (state.phase !== 'story_setup') return state;
      const hydrated = hydrateStoryScenarioBundle(action.payload.bundle);
      const meta = hydrated.meta;
      const filledStarters = state.starters.filter(
        (p): p is Player => p !== null,
      );
      const filledBench = state.bench.filter((p): p is Player => p !== null);
      if (filledStarters.length < 11) return state;

      // Story Mode uses era cash budget with zero FFP penalties
      const storyBudgetState = {
        ...createDefaultSeasonBudgetState(),
        capM: UNCAPPED_BUDGET_M,
        initialSpentM: 0,
        excessM: 0,
        excessPct: 0,
        ffpTier: 0 as const,
        transferCashM: meta.cashBudgetM,
        openingCashM: meta.cashBudgetM,
        chemPenalty: 0,
        window1MaxAttempts: 3,
        window2MaxAttempts: 3,
        window3MaxAttempts: 3,
        scoreMultiplier: 1.0,
        extraLossMoraleDrop: 0,
      };

      const chem = calculateChemistry(
        state.formation,
        filledStarters,
        state.defaultTactic,
        state.manager.traitId,
        undefined,
        { userClubName: state.userClub.name },
      );
      const ratings = calculateTeamRatings(
        state.formation,
        filledStarters,
        chem.total,
        state.manager.traitId,
        chem.slotSynergies,
        state.defaultTactic,
      );
      const userClubEntry = buildUserClubEntry(
        state.userClub,
        state.formation,
        state.defaultTactic,
        filledStarters,
        ratings,
      );

      const clubs = hydrated.domesticClubs.map((c) =>
        c.id === USER_CLUB_ID ? userClubEntry : c,
      );
      const aiRosters = { ...hydrated.domesticAiRosters };
      const fixtures = generateDoubleRoundRobin(clubs);
      const standings = createInitialStandings(clubs);
      const allPlayerStats = createInitialPlayerStatsMap({
        clubs,
        userClub: userClubEntry,
        userSquad: [...filledStarters, ...filledBench],
        aiRosters,
      });
      const totalRounds = (clubs.length - 1) * 2;
      const cup = createDomesticCupState(meta.leagueId, clubs, totalRounds);
      const cupPlayerStats = createInitialPlayerStatsMap({
        clubs,
        userClub: userClubEntry,
        userSquad: [...filledStarters, ...filledBench],
        aiRosters,
      });

      // Phase 1: Single winter transfer window ([17] for 34R Bundesliga / [19] for 38R leagues)
      const transferWindows = getSingleWinterTransferWindows(totalRounds);

      const storyBlocked = collectGlobalBlockedYouthNames({
        usedYouthNames: state.usedYouthNames,
        starters: filledStarters,
        bench: filledBench,
        aiRosters,
        storyMode: hydrated.runtimeState,
      });
      const openingStoryYouth = generateOpeningAcademyYouth({
        leagueId: meta.leagueId,
        userClubName: state.userClub.name,
        seasonNumber: 1,
        managerTraitId: state.manager.traitId,
        userSquad: [...filledStarters, ...filledBench],
        existingNames: storyBlocked,
        usedYouthNames: state.usedYouthNames,
      });
      const storyUsedYouthNames = mergeUsedYouthNames(
        state.usedYouthNames,
        openingStoryYouth.map((y) => y.name),
      );

      const season: SeasonState = {
        runId: `story_${meta.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        leagueId: meta.leagueId,
        replacedClubName: meta.clubName,
        defaultTactic: state.defaultTactic,
        nextMatchTactic: null,
        clubs,
        aiRosters,
        fixtures,
        currentRound: 0,
        totalRounds,
        transferWindows,
        standings,
        otherLeagues: {},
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
        departedPlayerIds: [],
        freeAgentPool: [],
        releasedToFaIds: [],
        userReleasedFaIds: [],
        loanedIn: [],
        academyYouth: openingStoryYouth,
        usedYouthNames: storyUsedYouthNames,
        academyGrowthEvents: [],
        academyMidseasonCheckDone: false,
        faSigningsUsed: 0,
        acquiredInCurrentWindowIds: [],
        faDramaShockHints: [],
        youthMatchGrowthEvents: [],
        playerConditions: {},
        managerEvents: {
          ...createDefaultManagerEventsState(),
          ...(action.payload.seenEventIds?.length ? { seenBeforeIds: [...action.payload.seenEventIds] } : {}),
        },
        pendingInjuryAlerts: [],
        budgetState: storyBudgetState,
        pendingFfpOpeningNotice: false,
        tacticalAdaptation: createInitialTacticalAdaptationState(),
        staffCoach: createInitialStaffCoachState(),
        awakenedPlayers: {},
        pendingAwakeningAlerts: [],
        storyFocusPlayerIds: hydrated.runtimeState.awakeningFocusPlayerIds,
        focusedDevelopmentPlayerIds: buildInitialStoryFocusedPlayerIds({
          starters: filledStarters,
          bench: filledBench,
          awakeningFocusPlayerIds: hydrated.runtimeState.awakeningFocusPlayerIds,
          missionKeyPlayerIds: hydrated.runtimeState.missionKeyPlayerIds,
        }),
      };

      const openingStoryOdds = appendSeasonOddsSnapshots({
        season,
        userStarters: filledStarters,
        userBench: filledBench,
      });
      season.titleOddsHistory = openingStoryOdds.titleOddsHistory;
      season.mvpOddsHistory = openingStoryOdds.mvpOddsHistory;
      season.pendingKickoffBriefing = false;
      season.pendingMidSeasonReview = false;
      season.midSeasonReviewShown = false;

      const initialStoryState: GameState = {
        ...state,
        phase: 'season',
        season,
        usedYouthNames: storyUsedYouthNames,
        phase2Handoff: null,
        storyMode: {
          ...hydrated.runtimeState,
          signingsThisWindow: 0,
          codexRecorded: false,
        },
      };
      return syncOrRotateAlwaysFaMarket(initialStoryState);
    }

    case 'RESUME_STORY_SAVE': {
      return action.payload.savedState;
    }

    case 'EXIT_STORY_TO_TITLE': {
      const normalSaved = loadSavedGameState();
      if (normalSaved.phase !== 'title' && !normalSaved.storyMode) {
        return {
          ...hydrateWithPersistedProfile(createInitialState()),
          phase: 'title',
        };
      }
      return hydrateWithPersistedProfile(createInitialState());
    }

    case 'MARK_STORY_CODEX_RECORDED': {
      if (!state.storyMode) return state;
      return {
        ...state,
        storyMode: {
          ...state.storyMode,
          codexRecorded: true,
        },
      };
    }

    case 'SET_PLAYER_TACTICS': {
      const sanitized = sanitizePlayerTactics(
        action.payload.config,
        state.starters,
        state.bench,
        { includeBench: Boolean(state.season?.liveHalftime) },
      );
      return {
        ...state,
        playerTactics: sanitized,
      };
    }

    case 'SET_PLAYER_INDIVIDUAL_ROLE': {
      const current = state.playerTactics ?? createDefaultPlayerTacticsConfig();
      const { playerId, roleId } = action.payload;
      const filtered = current.individualRoles.filter(
        (r) => r.playerId !== playerId,
      );
      let nextRoles = filtered;
      if (roleId !== null) {
        if (filtered.length >= MAX_INDIVIDUAL_ROLES) {
          // Keep max 3 cap; ignore adding 4th until one is cleared
          return state;
        }
        nextRoles = [...filtered, { playerId, roleId }];
      }
      const sanitized = sanitizePlayerTactics(
        { ...current, individualRoles: nextRoles },
        state.starters,
        state.bench,
        { includeBench: Boolean(state.season?.liveHalftime) },
      );
      return {
        ...state,
        playerTactics: sanitized,
      };
    }

    case 'SET_FOCAL_POINT': {
      const current = state.playerTactics ?? createDefaultPlayerTacticsConfig();
      const sanitized = sanitizePlayerTactics(
        { ...current, focalPoint: action.payload },
        state.starters,
        state.bench,
        { includeBench: Boolean(state.season?.liveHalftime) },
      );
      return {
        ...state,
        playerTactics: sanitized,
      };
    }

    case 'SET_SET_PIECE_TAKER': {
      const current = state.playerTactics ?? createDefaultPlayerTacticsConfig();
      const { kind, playerId } = action.payload;
      const nextTakers = { ...current.setPieceTakers };
      if (kind === 'penalty') nextTakers.penaltyPlayerId = playerId;
      else if (kind === 'directFk') nextTakers.directFkPlayerId = playerId;
      else if (kind === 'cornerFk') nextTakers.cornerFkPlayerId = playerId;
      const sanitized = sanitizePlayerTactics(
        { ...current, setPieceTakers: nextTakers },
        state.starters,
        state.bench,
        { includeBench: Boolean(state.season?.liveHalftime) },
      );
      return {
        ...state,
        playerTactics: sanitized,
      };
    }

    case 'SET_SUBSTITUTION_POLICY': {
      const current = state.playerTactics ?? createDefaultPlayerTacticsConfig();
      const mergedPolicy: SubstitutionPolicy = {
        ...current.substitutionPolicy,
        ...action.payload,
        ...(action.payload.protectedPlayerIds
          ? {
              protectedPlayerIds: Array.from(
                new Set(action.payload.protectedPlayerIds),
              ).slice(0, MAX_PROTECTED_PLAYERS),
            }
          : {}),
      };
      const sanitized = sanitizePlayerTactics(
        { ...current, substitutionPolicy: mergedPolicy },
        state.starters,
        state.bench,
        { includeBench: Boolean(state.season?.liveHalftime) },
      );
      return {
        ...state,
        playerTactics: sanitized,
      };
    }

    case 'RESET_PLAYER_TACTICS': {
      return {
        ...state,
        playerTactics: createDefaultPlayerTacticsConfig(),
      };
    }

    case 'CLUBHOUSE_ENCOURAGE_PLAYER': {
      return applyClubhouseEncouragement(state, action.payload.playerId).nextState;
    }

    case 'COMPLETE_CLUBHOUSE_DRILL': {
      return applyClubhouseDrillResult(state, action.payload).nextState;
    }

    case 'RETURN_TO_TITLE': {
      clearPhase2Handoff();
      return hydrateWithPersistedProfile(createInitialState());
    }

    case 'RESUME_CAREER_SAVE': {
      const saved = action.payload.savedState;
      if (!saved || saved.storyMode || saved.phase === 'title') return state;
      return saved;
    }

    case 'RESET_GAME': {
      if (state.storyMode) {
        clearActiveStorySave();
        return {
          ...hydrateWithPersistedProfile(createInitialState()),
          phase: 'story_hub',
        };
      }
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(GAME_STORAGE_KEY);
        }
      } catch {
        // Ignore
      }
      clearPhase2Handoff();
      return hydrateWithPersistedProfile(createInitialState());
    }

    default:
      return state;
  }
}

function attachPostMatchModalNotices(
  prev: GameState,
  next: GameState,
): GameState {
  if (!next.season) return next;
  let season = next.season;
  let seasonChanged = false;

  if (
    prev.phase === 'season' &&
    next.phase === 'season_end' &&
    !season.pendingLeagueFinaleBanner
  ) {
    season = { ...season, pendingLeagueFinaleBanner: true };
    seasonChanged = true;
  } else if (
    season.pendingLeagueFinaleBanner &&
    (next.phase !== 'season_end' ||
      (!prev.season?.ucl && Boolean(season.ucl)))
  ) {
    season = { ...season, pendingLeagueFinaleBanner: false };
    seasonChanged = true;
  }

  const prevUcl = prev.season?.ucl;
  const nextUcl = season.ucl;
  if (prevUcl && nextUcl) {
    let updatedUcl = nextUcl;
    let uclChanged = false;

    if (
      prevUcl.leaguePhaseRound < 8 &&
      nextUcl.leaguePhaseRound >= 8 &&
      !nextUcl.isDirectR16 &&
      !nextUcl.completed &&
      !updatedUcl.lpStandingsNoticePending
    ) {
      updatedUcl = { ...updatedUcl, lpStandingsNoticePending: true };
      uclChanged = true;
    }

    if (prevUcl.stage !== nextUcl.stage && !nextUcl.userEliminatedAt) {
      let nextMs: NonNullable<typeof updatedUcl.pendingMilestoneStage> | null =
        null;
      if (
        nextUcl.stage === 'r16' ||
        nextUcl.stage === 'qf' ||
        nextUcl.stage === 'sf' ||
        nextUcl.stage === 'final'
      ) {
        nextMs = nextUcl.stage;
      } else if (
        nextUcl.stage === 'completed' &&
        nextUcl.championTeamId === USER_CLUB_ID
      ) {
        nextMs = 'champion';
      }
      if (nextMs && updatedUcl.pendingMilestoneStage !== nextMs) {
        updatedUcl = { ...updatedUcl, pendingMilestoneStage: nextMs };
        uclChanged = true;
      }
    }

    if (uclChanged) {
      season = { ...season, ucl: updatedUcl };
      seasonChanged = true;
    }
  }

  return seasonChanged ? { ...next, season } : next;
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  let next = coreGameReducer(state, action);
  const cashAfterActionM = next.season?.budgetState?.transferCashM;
  // Pre-season signings are ordinary squad players once the league kicks off
  if (
    next.season &&
    next.season.currentRound > 0 &&
    state.season?.currentRound === 0 &&
    next.season.acquiredInCurrentWindowIds?.length
  ) {
    next = { ...next, season: { ...next.season, acquiredInCurrentWindowIds: [] } };
  }
  // Phase 2 & 3 Sync: Round-advance hooks for odds history, pre-seeded transfer hints, midseason academy growth, and 5~6R Always-On FA rotation
  if (
    next.season &&
    next.season.currentRound > (state.season?.currentRound ?? 0)
  ) {
    const midRound = next.season.transferWindows?.[0] ?? Math.floor(next.season.totalRounds / 2);
    if (
      !next.season.academyMidseasonCheckDone &&
      next.season.currentRound >= midRound &&
      (next.season.academyYouth?.length ?? 0) > 0
    ) {
      const midRes = evaluateMidseasonAcademyGrowth({
        academyYouth: next.season.academyYouth!,
        seasonNumber: next.season.seasonNumber ?? 1,
        round: next.season.currentRound,
      });
      next = {
        ...next,
        season: {
          ...next.season,
          academyYouth: midRes.nextAcademyYouth,
          academyGrowthEvents: [
            ...midRes.events,
            ...(next.season.academyGrowthEvents ?? []),
          ].slice(0, 24),
          academyMidseasonCheckDone: true,
        },
      };
    }

    if (next.season) {
      const nextOdds = appendSeasonOddsSnapshots({
        season: next.season,
        userStarters: next.starters,
        userBench: next.bench,
      });
      const nextHints = ensureUpcomingTransferHints({
        season: next.season,
        starters: next.starters,
        bench: next.bench,
        storyMode: next.storyMode,
      });
      // v12.91.0: whose contracts run out this summer is settled once, before the papers write about it
      const nextExpiringIds =
        next.season.expiringContractIds ??
        (!next.storyMode &&
        (next.season.seasonNumber ?? 1) < 3 &&
        isContractNewsRound(next.season.currentRound, next.season.totalRounds)
          ? settleExpiringContractIds({
              season: next.season,
              starters: next.starters,
              bench: next.bench,
              youthGraduateIds: next.dynasty?.youthGraduateIds,
            })
          : undefined);
      next = {
        ...next,
        season: {
          ...next.season,
          ...(nextExpiringIds ? { expiringContractIds: nextExpiringIds } : {}),
          pendingKickoffBriefing: false,
          titleOddsHistory: nextOdds.titleOddsHistory,
          mvpOddsHistory: nextOdds.mvpOddsHistory,
          upcomingTransferHints: nextHints,
        },
      };
    }

    const afterMidSeason = next.season;
    if (afterMidSeason && !next.storyMode) {
      next = processFaDramaShockRoundEvents(next);
    }

    const afterDramaSeason = next.season;
    if (
      afterDramaSeason &&
      (!afterDramaSeason.alwaysFaMarket ||
        afterDramaSeason.currentRound >= afterDramaSeason.alwaysFaMarket.nextRotationRound)
    ) {
      next = syncOrRotateAlwaysFaMarket(next);
    }
  }

  // v12.6.0: UCL Title Odds & Ballon d'Or Predictive Odds round/stage snapshot hook
  if (next.season?.ucl && next !== state) {
    const prevUcl = state.season?.ucl ?? null;
    const nextUcl = next.season.ucl;
    const nextStep = getUclOddsStepInfo(nextUcl).step;
    const prevStep = prevUcl ? getUclOddsStepInfo(prevUcl).step : -1;
    const existingUclHist = next.season.uclTitleOddsHistory ?? [];
    const existingBallonHist = next.season.ballonDorOddsHistory ?? [];
    const hasCurrentStep =
      existingUclHist.some((s) => s.round === nextStep) &&
      existingBallonHist.some((s) => s.round === nextStep);
    if (!hasCurrentStep && (prevStep !== nextStep || existingUclHist.length === 0)) {
      const nextUclOdds = appendUclAndBallonDorOddsSnapshots({
        season: next.season,
        userStarters: next.starters,
        userBench: next.bench,
      });
      next = {
        ...next,
        season: {
          ...next.season,
          uclTitleOddsHistory: nextUclOdds.uclTitleOddsHistory,
          ballonDorOddsHistory: nextUclOdds.ballonDorOddsHistory,
        },
      };
    }
  }

  // Record market & academy action cues for newsEngine (youth call-up, 6-month loan, big cash sale)
  if (next.season && next !== state) {
    const prevCues = next.season.recentMarketNewsCues ?? [];
    let addedCue: import('../types/game').RecentMarketNewsCue | null = null;

    if (action.type === 'CALL_UP_ACADEMY_YOUTH') {
      const calledUp = [...next.starters, ...next.bench].find(
        (p): p is Player => p !== null && p.id === action.payload.youthPlayerId,
      );
      if (calledUp) {
        addedCue = {
          id: `youth-${next.season.currentRound}-${calledUp.id}`,
          kind: 'youth_callup',
          round: next.season.currentRound,
          playerId: calledUp.id,
          playerName: calledUp.name,
          position: calledUp.position,
          ovr: calledUp.ovr,
        };
      }
    } else if (action.type === 'CASH_LOAN_PLAYER') {
      const p = action.payload.targetPlayer;
      if (next.season.transferMarket.signedPlayerIds.includes(p.id)) {
        addedCue = {
          id: `loan-${next.season.currentRound}-${p.id}`,
          kind: 'loan_in',
          round: next.season.currentRound,
          playerId: p.id,
          playerName: p.name,
          position: p.position,
          ovr: p.ovr,
          clubName: action.payload.originClub.name,
          feeM: Math.round(action.payload.loanFeeM),
        };
      }
    } else if (action.type === 'CASH_SELL_PLAYER' && action.payload.cashM >= 28) {
      const sold = [...state.starters, ...state.bench].find(
        (p): p is Player => p !== null && p.id === action.payload.playerId,
      );
      if (sold) {
        addedCue = {
          id: `sale-${next.season.currentRound}-${sold.id}`,
          kind: 'big_cash_sale',
          round: next.season.currentRound,
          playerId: sold.id,
          playerName: sold.name,
          position: sold.position,
          ovr: sold.ovr,
          clubName: action.payload.buyingClub.name,
          feeM: Math.round(action.payload.cashM),
        };
      }
    } else if (
      action.type === 'CASH_DECIDE_MEGA_OFFER' &&
      action.payload.decision === 'accepted' &&
      state.season?.transferMarket.winterMegaOffer
    ) {
      const mega = state.season.transferMarket.winterMegaOffer;
      addedCue = {
        id: `mega-${next.season.currentRound}-${mega.player.id}`,
        kind: 'big_cash_sale',
        round: next.season.currentRound,
        playerId: mega.player.id,
        playerName: mega.player.name,
        position: mega.player.position,
        ovr: mega.player.ovr,
        clubName: mega.buyingClub.name,
        feeM: Math.round(mega.offerCashM),
      };
    }

    if (addedCue && !prevCues.some((c) => c.id === addedCue!.id)) {
      next = {
        ...next,
        season: {
          ...next.season,
          recentMarketNewsCues: [addedCue, ...prevCues].slice(0, 12),
        },
      };
    }
  }
  // v12.89 tier careers: settle sponsor deals and debt, hand out the errands of a new stretch
  if (next.season && next.season !== state.season) next = syncClubBusiness(next);

  // Phase 1 Global Roster Integrity: cross-pool uniqueness across userSquad, 95 clubs, FA pool, academy, loans
  if (didWorldRostersChange(state, next)) {
    // v12.89: whoever left the squad in this action stays out of the user's free-agent market
    next = settleQuarantinedFreeAgents(dedupeRosterPools(syncUserDepartures(state, next)));
  }
  next = recordSeasonTransfers(state, next, action, cashAfterActionM);
  if (next.season?.awakenedPlayers) {
    const syncedStarters = applyAwakenedPlayersToSlots(
      next.starters,
      next.season.awakenedPlayers,
    );
    const syncedBench = applyAwakenedPlayersToSlots(
      next.bench,
      next.season.awakenedPlayers,
    );
    if (syncedStarters !== next.starters || syncedBench !== next.bench) {
      next = {
        ...next,
        starters: syncedStarters,
        bench: syncedBench,
      };
    }
  }
  if (next.season?.youthMatchUpdatedById) {
    const syncedYouthStarters = applyYouthMatchGrowthToSlots(
      next.starters,
      next.season.youthMatchUpdatedById,
    );
    const syncedYouthBench = applyYouthMatchGrowthToSlots(
      next.bench,
      next.season.youthMatchUpdatedById,
    );
    if (syncedYouthStarters !== next.starters || syncedYouthBench !== next.bench) {
      next = {
        ...next,
        starters: syncedYouthStarters,
        bench: syncedYouthBench,
      };
    }
  }
  if (next.season?.roleDevUpdatedById) {
    const syncedRoleStarters = applyRoleDevUpdatesToSlots(
      next.starters,
      next.season.roleDevUpdatedById,
    );
    const syncedRoleBench = applyRoleDevUpdatesToSlots(
      next.bench,
      next.season.roleDevUpdatedById,
    );
    if (syncedRoleStarters !== next.starters || syncedRoleBench !== next.bench) {
      next = {
        ...next,
        starters: syncedRoleStarters,
        bench: syncedRoleBench,
      };
    }
  }
  next = syncDynastyLedgerOnStateTransition(state, next, action.type);
  // v13.1.0: rivals and old pupils read the ledger and the transfer log, so they come after both
  if (next.dynasty && next.season && next.season !== state.season && !next.storyMode) {
    const dynasty = recordDynastyNarrative({
      dynasty: next.dynasty,
      season: next.season,
      previousSeason: state.season,
      squadIds: new Set([...next.starters, ...next.bench].flatMap((p) => (p ? [p.id] : []))),
    });
    if (dynasty !== next.dynasty) next = { ...next, dynasty };
  }
  next = attachPostMatchModalNotices(state, next);
  if (next.season && state.season && next.season.standings !== state.season.standings) {
    const move = readLeagueRankMove(state.season.standings, next.season.standings, next.season.currentRound);
    if (move) next = { ...next, season: { ...next.season, lastLeagueRankMove: move } };
  }
  if (
    next.season &&
    !next.season.liveHalftime &&
    next.season.injuryAutoReturns &&
    next.season.injuryAutoReturns.length > 0 &&
    next.season.playerConditions
  ) {
    const res = resolveAutoReturnInjuredStarters({
      starters: next.starters,
      bench: next.bench,
      conditionMap: next.season.playerConditions,
      autoReturns: next.season.injuryAutoReturns,
      formation: next.formation,
    });

    if (
      res.returnedNotifications.length > 0 ||
      res.remainingAutoReturns.length !== next.season.injuryAutoReturns.length
    ) {
      next = {
        ...next,
        starters: res.starters,
        bench: res.bench,
        season: {
          ...next.season,
          injuryAutoReturns: res.remainingAutoReturns,
          injuryReturnToasts:
            res.returnedNotifications.length > 0
              ? [
                  ...(next.season.injuryReturnToasts ?? []),
                  ...res.returnedNotifications,
                ]
              : next.season.injuryReturnToasts,
        },
      };
    }
  }

  const rostersOrLiveChanged =
    next.starters !== state.starters ||
    next.bench !== state.bench ||
    Boolean(next.season?.liveHalftime) !== Boolean(state.season?.liveHalftime);
  if (next.playerTactics && rostersOrLiveChanged) {
    const cleanedTactics = sanitizePlayerTactics(
      next.playerTactics,
      next.starters,
      next.bench,
      { includeBench: Boolean(next.season?.liveHalftime) },
    );
    next = {
      ...next,
      playerTactics: cleanedTactics,
    };
  }

  return next;
}

const CANONICAL_PLAYERS_BY_ID: Map<string, Player> = (() => {
  const map = new Map<string, Player>();
  for (const p of LEGEND_PLAYERS) map.set(p.id, p);
  for (const p of ACTIVE_PLAYERS) {
    if (!map.has(p.id)) map.set(p.id, p);
  }
  for (const ext of UCL_EXTERNAL_TEAMS) {
    for (const p of ext.roster) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
  }
  return map;
})();

type CompactPlayerRef = {
  id: string;
  _ref: 1;
  ovr?: number;
  age?: number;
  att?: number;
  mid?: number;
  def?: number;
  stamina?: number;
  club?: string;
  leagueId?: Player['leagueId'];
  potentialCap?: number;
  isRetiringThisSeason?: boolean;
  awakeningSpent?: boolean;
};

function compactPlayerForStorage(
  player: Player,
  preserveDynastyDeltas = false,
  preserveStoryDetails = false,
): Player | CompactPlayerRef {
  if (!player.isGenerated) {
    const canonical = CANONICAL_PLAYERS_BY_ID.get(player.id);
    if (canonical) {
      const ref: CompactPlayerRef = { id: player.id, _ref: 1 };
      // v11.5.0: a player living away from his catalog club (transferred / sold copy) always keeps
      // his deltas so a reload can never reset him to the original-club catalog copy.
      if (preserveDynastyDeltas || player.club !== canonical.club) {
        if (player.ovr !== canonical.ovr) ref.ovr = player.ovr;
        if (player.age !== undefined && player.age !== canonical.age) ref.age = player.age;
        if (player.att !== canonical.att) ref.att = player.att;
        if (player.mid !== canonical.mid) ref.mid = player.mid;
        if (player.def !== canonical.def) ref.def = player.def;
        if (player.stamina !== canonical.stamina) ref.stamina = player.stamina;
        if (player.club !== canonical.club) ref.club = player.club;
        if (player.leagueId !== canonical.leagueId) ref.leagueId = player.leagueId;
        if (
          player.potentialCap !== undefined &&
          player.potentialCap !== canonical.potentialCap
        ) {
          ref.potentialCap = player.potentialCap;
        }
        if (player.isRetiringThisSeason) ref.isRetiringThisSeason = true;
        if (player.awakeningSpent) ref.awakeningSpent = true;
      }
      return ref;
    }
  }
  return {
    id: player.id,
    name: player.name,
    position: player.position,
    mainPositions: player.mainPositions,
    secondaryPositions: player.secondaryPositions,
    ovr: player.ovr,
    nationality: player.nationality,
    nationalityCode: player.nationalityCode,
    leagueId: player.leagueId,
    club: player.club,
    att: player.att,
    mid: player.mid,
    def: player.def,
    stamina: player.stamina,
    playstyles: player.playstyles,
    scoutNote: preserveStoryDetails ? player.scoutNote : '',
    isLegend: player.isLegend,
    ...(preserveStoryDetails && player.attrs ? { attrs: player.attrs } : {}),
    ...(preserveStoryDetails && player.formerClubs && player.formerClubs.length > 0
      ? { formerClubs: player.formerClubs }
      : {}),
    ...(player.awakening ? { awakening: player.awakening } : {}),
    ...(player.age !== undefined ? { age: player.age } : {}),
    ...(player.potentialCap !== undefined ? { potentialCap: player.potentialCap } : {}),
    ...(player.isYouthAcademy ? { isYouthAcademy: true } : {}),
    ...(player.isHomegrownYouth ? { isHomegrownYouth: true } : {}),
    ...(player.academyInitialOvr !== undefined
      ? { academyInitialOvr: player.academyInitialOvr }
      : {}),
    ...(player.academyBreakthroughTag
      ? { academyBreakthroughTag: player.academyBreakthroughTag }
      : {}),
    ...(player.academyReportLine
      ? { academyReportLine: player.academyReportLine }
      : {}),
    ...(player.academyJoinedSeason !== undefined
      ? { academyJoinedSeason: player.academyJoinedSeason }
      : {}),
    ...(player.academyLastGrowthDelta !== undefined
      ? { academyLastGrowthDelta: player.academyLastGrowthDelta }
      : {}),
    ...(player.promotedSeasonNumber !== undefined
      ? { promotedSeasonNumber: player.promotedSeasonNumber }
      : {}),
    ...(player.isRetiringThisSeason ? { isRetiringThisSeason: true } : {}),
    ...(player.isGenerated ? { isGenerated: true } : {}),
    ...(player.awakeningSpent ? { awakeningSpent: true } : {}),
  };
}

function hydratePlayerFromCatalog(
  raw: Player | CompactPlayerRef,
  preserveDynastyDeltas = false,
): Player | null {
  if (!raw || typeof raw.id !== 'string') return null;
  if ('_ref' in raw && raw._ref === 1) {
    const canonical = CANONICAL_PLAYERS_BY_ID.get(raw.id);
    if (!canonical) return null;
    const hasDelta =
      raw.ovr !== undefined ||
      raw.age !== undefined ||
      raw.att !== undefined ||
      raw.mid !== undefined ||
      raw.def !== undefined ||
      raw.stamina !== undefined ||
      raw.club !== undefined ||
      raw.leagueId !== undefined ||
      raw.potentialCap !== undefined ||
      raw.isRetiringThisSeason === true ||
      raw.awakeningSpent === true;
    if (!hasDelta) return canonical;
    const nextClub = raw.club ?? canonical.club;
    const formerClubs =
      nextClub !== canonical.club
        ? appendFormerClubOnTransfer(canonical, nextClub)
        : canonical.formerClubs;
    const merged: Player = {
      ...canonical,
      ...(raw.ovr !== undefined ? { ovr: raw.ovr } : {}),
      ...(raw.age !== undefined ? { age: raw.age } : {}),
      ...(raw.att !== undefined ? { att: raw.att } : {}),
      ...(raw.mid !== undefined ? { mid: raw.mid } : {}),
      ...(raw.def !== undefined ? { def: raw.def } : {}),
      ...(raw.stamina !== undefined ? { stamina: raw.stamina } : {}),
      ...(raw.club !== undefined ? { club: raw.club } : {}),
      ...(raw.leagueId !== undefined ? { leagueId: raw.leagueId } : {}),
      ...(raw.potentialCap !== undefined ? { potentialCap: raw.potentialCap } : {}),
      ...(raw.isRetiringThisSeason ? { isRetiringThisSeason: true } : {}),
      ...(raw.awakeningSpent ? { awakeningSpent: true } : {}),
      ...(formerClubs ? { formerClubs } : {}),
    };
    const withAttrs: Player = { ...merged, attrs: getPlayerAttributes(merged) };
    // v12.48.0: the catalog sheet belongs to the catalog OVR - a grown / declined OVR gets a sheet to match
    return raw.ovr !== undefined && raw.ovr !== canonical.ovr
      ? rebaseAttributesToOvr(withAttrs)
      : withAttrs;
  }
  const player = raw as Player;
  if (!player.isGenerated) {
    const canonical = CANONICAL_PLAYERS_BY_ID.get(player.id);
    if (canonical) {
      if (!preserveDynastyDeltas) return canonical;
      const hasDelta =
        player.ovr !== canonical.ovr ||
        (player.age !== undefined && player.age !== canonical.age) ||
        player.att !== canonical.att ||
        player.mid !== canonical.mid ||
        player.def !== canonical.def ||
        player.stamina !== canonical.stamina ||
        player.club !== canonical.club ||
        player.leagueId !== canonical.leagueId ||
        (player.potentialCap !== undefined &&
          player.potentialCap !== canonical.potentialCap) ||
        player.isRetiringThisSeason === true ||
        player.awakeningSpent === true ||
        Boolean(player.awakening) ||
        Boolean(player.formerClubs && player.formerClubs.length > 0) ||
        Boolean(player.growthLog && player.growthLog.length > 0);
      if (!hasDelta) return canonical;
      const combinedFormerBase =
        player.club !== canonical.club
          ? appendFormerClubOnTransfer(
              {
                ...canonical,
                formerClubs: Array.from(
                  new Set([
                    ...(canonical.formerClubs ?? []),
                    ...(player.formerClubs ?? []),
                  ]),
                ),
              },
              player.club,
            )
          : player.formerClubs ?? canonical.formerClubs;
      const merged: Player = {
        ...canonical,
        ovr: player.ovr,
        ...(player.age !== undefined ? { age: player.age } : {}),
        att: player.att,
        mid: player.mid,
        def: player.def,
        stamina: player.stamina,
        club: player.club,
        leagueId: player.leagueId,
        ...(combinedFormerBase ? { formerClubs: combinedFormerBase } : {}),
        ...(player.potentialCap !== undefined
          ? { potentialCap: player.potentialCap }
          : {}),
        ...(player.isRetiringThisSeason ? { isRetiringThisSeason: true } : {}),
        ...(player.awakening ? { awakening: player.awakening } : {}),
        ...(player.awakeningSpent ? { awakeningSpent: true } : {}),
        // v12.53.0: a pre-split sheet takes the catalog's real speed / strength (moved by its growth)
        ...(player.attrs
          ? { attrs: adoptCanonicalPacePhysical(player.attrs, getPlayerAttributes(canonical)) }
          : {}),
        ...(player.growthLog && player.growthLog.length > 0
          ? { growthLog: player.growthLog }
          : {}),
      };
      return merged.attrs
        ? merged
        : { ...merged, attrs: getPlayerAttributes(merged) };
    }
  }
  if (!player.attrs) {
    return { ...player, attrs: getPlayerAttributes(player) };
  }
  return player;
}

/**
 * v12.91.0: what only the user's own copy of a player knows: how and when he joined, whose loan he is on and his
 * role training. The catalog copy has none of it, so a page refresh used to turn a loan into a free permanent
 * signing and to forget where every signing came from.
 */
function keepSquadOnlyFields(saved: Player, hydrated: Player): Player {
  const unlocked = (saved.roleDev?.unlockedPlaystyles ?? []).filter(
    (ps) => !hydrated.playstyles.includes(ps),
  );
  // v15.4 a man who moved keeps the club he plays for now (the catalog still has him at his old one)
  const hasMoved =
    saved.acquiredVia !== undefined || saved.isLoanedIn === true || (saved.formerClubs?.length ?? 0) > 0;
  const kept: Partial<Player> = {
    ...(hasMoved && saved.club
      ? {
          club: saved.club,
          leagueId: saved.leagueId,
          ...(saved.formerClubs ? { formerClubs: saved.formerClubs } : {}),
        }
      : {}),
    ...(saved.acquiredVia !== undefined ? { acquiredVia: saved.acquiredVia } : {}),
    ...(saved.acquiredSeasonNumber !== undefined
      ? { acquiredSeasonNumber: saved.acquiredSeasonNumber }
      : {}),
    ...(saved.isLoanedIn
      ? {
          isLoanedIn: true,
          loanOriginClubId: saved.loanOriginClubId,
          loanOriginClubName: saved.loanOriginClubName,
          loanOriginLeagueId: saved.loanOriginLeagueId,
          loanFeeM: saved.loanFeeM,
        }
      : {}),
    ...(saved.roleDev ? { roleDev: saved.roleDev } : {}),
    ...(unlocked.length > 0 ? { playstyles: [...hydrated.playstyles, ...unlocked] } : {}),
  };
  return Object.keys(kept).length > 0 ? { ...hydrated, ...kept } : hydrated;
}

function compactRosterMapForStorage(
  rosters: Record<string, Player[]> | undefined,
  preserveDynastyDeltas = false,
  preserveStoryDetails = false,
): Record<string, Player[]> {
  if (!rosters) return {};
  const out: Record<string, (Player | CompactPlayerRef)[]> = {};
  for (const [clubId, list] of Object.entries(rosters)) {
    if (!Array.isArray(list)) continue;
    out[clubId] = list.map((p) =>
      compactPlayerForStorage(p, preserveDynastyDeltas, preserveStoryDetails),
    );
  }
  return out as unknown as Record<string, Player[]>;
}

function hydrateRosterMapFromCatalog(
  rosters: Record<string, Player[]> | undefined,
): Record<string, Player[]> {
  if (!rosters) return {};
  const out: Record<string, Player[]> = {};
  for (const [clubId, list] of Object.entries(rosters)) {
    if (!Array.isArray(list)) continue;
    out[clubId] = (list as (Player | CompactPlayerRef)[])
      .map((p) => hydratePlayerFromCatalog(p))
      .filter((p): p is Player => p !== null);
  }
  return out;
}

function hydrateDynastyExternalRosters(
  rosters: Record<string, Player[]> | undefined,
): Record<string, Player[]> | undefined {
  if (!rosters) return rosters;
  const hydrated = hydrateRosterMapFromCatalog(rosters);
  const out: Record<string, Player[]> = { ...hydrated };
  for (const ext of UCL_EXTERNAL_TEAMS) {
    const cur = out[ext.club.id];
    const valid =
      Array.isArray(cur) &&
      cur.length >= 11 &&
      cur.every(
        (p) =>
          Boolean(p) &&
          typeof p.id === 'string' &&
          Array.isArray(p.mainPositions) &&
          p.mainPositions.length > 0 &&
          typeof p.ovr === 'number',
      );
    if (!valid) {
      out[ext.club.id] = ext.roster.map((p) => ({ ...p }));
    }
  }
  return out;
}

function stripRedundantSingleClubAiStints(
  st: PlayerSeasonStats,
): PlayerSeasonStats {
  if (st.isUserTeam) return st;
  if (st.transferHistory && st.transferHistory.length > 0) return st;
  const stintKeys = st.clubStints ? Object.keys(st.clubStints) : [];
  if (stintKeys.length > 1) return st;
  if (stintKeys.length === 1 && stintKeys[0] !== st.teamId) return st;
  const regKeys = st.registeredCompetitionsByClub
    ? Object.keys(st.registeredCompetitionsByClub)
    : [];
  const stripReg =
    regKeys.length === 0 || (regKeys.length === 1 && regKeys[0] === st.teamId);
  if (!st.clubStints && (!st.registeredCompetitionsByClub || !stripReg)) {
    return st;
  }
  const {
    clubStints: _droppedStints,
    registeredCompetitionsByClub: droppedReg,
    ...rest
  } = st;
  return stripReg || !droppedReg
    ? rest
    : { ...rest, registeredCompetitionsByClub: droppedReg };
}

function compactPlayerStatsMapForStorage(
  map: Record<string, PlayerSeasonStats> | undefined,
  pruneZeroContributionAi = false,
  maxAiEntries?: number,
): Record<string, PlayerSeasonStats> {
  if (!map) return {};
  const out: Record<string, PlayerSeasonStats> = {};
  const aiCandidates: [string, PlayerSeasonStats, number][] = [];
  for (const [id, st] of Object.entries(map)) {
    if (st.isUserTeam || (st.clubStints?.[USER_CLUB_ID]?.appearances ?? 0) > 0) {
      out[id] = st;
      continue;
    }
    if (
      st.appearances <= 0 &&
      st.goals <= 0 &&
      st.assists <= 0 &&
      st.cleanSheets <= 0
    ) {
      continue;
    }
    if (
      pruneZeroContributionAi &&
      st.goals <= 0 &&
      st.assists <= 0 &&
      st.cleanSheets <= 0 &&
      st.avgRating < 7.2
    ) {
      continue;
    }
    const compactEntry = stripRedundantSingleClubAiStints(st);
    if (maxAiEntries !== undefined) {
      const score =
        st.goals * 4 + st.assists * 3 + st.cleanSheets * 3 + st.avgRating;
      aiCandidates.push([id, compactEntry, score]);
    } else {
      out[id] = compactEntry;
    }
  }
  if (maxAiEntries !== undefined) {
    aiCandidates.sort((a, b) => b[2] - a[2]);
    for (let i = 0; i < Math.min(maxAiEntries, aiCandidates.length); i += 1) {
      const [id, entry] = aiCandidates[i];
      out[id] = entry;
    }
  }
  return out;
}

function compactConditionsForLocalStorage(
  map: PlayerConditionMap | undefined,
  userSquadIds: Set<string>,
  activeLeaguePlayerIds?: Set<string>,
  dropNonInjuredAi = false,
): PlayerConditionMap {
  const base = compactConditionMapForStorage(map);
  const out: PlayerConditionMap = {};
  for (const [id, c] of Object.entries(base)) {
    if (userSquadIds.has(id) || c.injury !== null || (c.suspendedMatches ?? 0) > 0) {
      out[id] = c;
      continue;
    }
    if (dropNonInjuredAi) continue;
    // For non-injured AI players, only persist non-neutral morale for active league / UCL rosters
    if (
      c.morale !== 0 &&
      (!activeLeaguePlayerIds || activeLeaguePlayerIds.has(id))
    ) {
      out[id] = c;
    }
  }
  return out;
}

function compactMatchResultForStorage(
  result: MatchResult,
  options?: { keepGoalEventsOnly?: boolean; keepPlayerRatings?: boolean },
): MatchResult {
  const keepGoalEventsOnly = Boolean(options?.keepGoalEventsOnly);
  const keepPlayerRatings = Boolean(options?.keepPlayerRatings);
  return {
    ...result,
    events: keepGoalEventsOnly
      ? result.events.filter((e) => e.type === 'goal')
      : [],
    playerRatings: keepPlayerRatings ? result.playerRatings : [],
    tacticsGrowthReport: undefined,
    extraTime: result.extraTime
      ? {
          ...result.extraTime,
          etEvents: keepGoalEventsOnly
            ? result.extraTime.etEvents.filter((e) => e.type === 'goal')
            : [],
        }
      : undefined,
  };
}

function compactCupForLocalStorage(
  cup: SeasonState['cup'],
  compactUserNodes = false,
): SeasonState['cup'] {
  if (!cup) return cup;
  const compactNodes = (nodes: typeof cup.rounds.r16) =>
    nodes.map((node) => {
      if (!node.result) return node;
      const isUserNode =
        node.homeTeamId === USER_CLUB_ID || node.awayTeamId === USER_CLUB_ID;
      if (isUserNode && !compactUserNodes) return node;
      return {
        ...node,
        result: compactMatchResultForStorage(node.result, {
          keepGoalEventsOnly: isUserNode,
        }),
      };
    });
  return {
    ...cup,
    rounds: {
      r16: compactNodes(cup.rounds.r16),
      qf: compactNodes(cup.rounds.qf),
      sf: compactNodes(cup.rounds.sf),
      final: compactNodes(cup.rounds.final),
    },
  };
}

function compactUclForLocalStorage(
  ucl: SeasonState['ucl'],
  preserveDynastyDeltas = false,
  compactUserTies = false,
  preserveStoryDetails = false,
): SeasonState['ucl'] {
  if (!ucl) return ucl;
  const compactTies = (ties: typeof ucl.ties.r16) =>
    ties.map((tie) => {
      const isUserTie =
        tie.teamAId === USER_CLUB_ID || tie.teamBId === USER_CLUB_ID;
      if (isUserTie && !compactUserTies) return tie;
      return {
        ...tie,
        ...(tie.leg1
          ? {
              leg1: compactMatchResultForStorage(tie.leg1, {
                keepGoalEventsOnly: isUserTie,
              }),
            }
          : {}),
        ...(tie.leg2
          ? {
              leg2: compactMatchResultForStorage(tie.leg2, {
                keepGoalEventsOnly: isUserTie,
              }),
            }
          : {}),
      };
    });
  return {
    ...ucl,
    aiRosters: compactRosterMapForStorage(
      ucl.aiRosters,
      preserveDynastyDeltas,
      preserveStoryDetails,
    ),
    leaguePhaseFixtures: ucl.leaguePhaseFixtures.map((f) =>
      f.played && f.result
        ? {
            id: f.id,
            round: f.round,
            homeTeamId: f.homeTeamId,
            awayTeamId: f.awayTeamId,
            played: true,
          }
        : f,
    ),
    ties: {
      playoff: compactTies(ucl.ties.playoff),
      r16: compactTies(ucl.ties.r16),
      qf: compactTies(ucl.ties.qf),
      sf: compactTies(ucl.ties.sf),
      final: compactTies(ucl.ties.final),
    },
  };
}

function compactOtherLeaguesForLocalStorage(
  otherLeagues: SeasonState['otherLeagues'],
  preserveDynastyDeltas = false,
  aggressive = false,
  emergency = false,
  preserveStoryDetails = false,
): SeasonState['otherLeagues'] {
  if (!otherLeagues) return otherLeagues;
  const out: SeasonState['otherLeagues'] = {};
  const leagueStatsCap = emergency ? 20 : aggressive ? 40 : 60;
  const cupStatsCap = emergency ? 10 : aggressive ? 15 : 25;
  for (const [lid, lg] of Object.entries(otherLeagues) as [
    LeagueId,
    SeasonState['otherLeagues'][LeagueId],
  ][]) {
    if (!lg) continue;
    out[lid] = {
      ...lg,
      aiRosters: compactRosterMapForStorage(
        lg.aiRosters,
        preserveDynastyDeltas,
        preserveStoryDetails,
      ),
      fixtures: lg.fixtures.filter((f) => !f.played),
      ...(lg.cup ? { cup: compactCupForLocalStorage(lg.cup, true) } : {}),
      playerStats: compactPlayerStatsMapForStorage(
        lg.playerStats,
        true,
        leagueStatsCap,
      ),
      cupPlayerStats: compactPlayerStatsMapForStorage(
        lg.cupPlayerStats,
        true,
        cupStatsCap,
      ),
    };
  }
  return out;
}

/**
 * Compacts GameState for localStorage persistence so a full 38R + 4-league + Cup + UCL
 * 3-season dynasty stays well under the 5MB browser quota (preventing silent QuotaExceededError
 * save failures that previously rolled users back to earlier rounds on refresh).
 * Deliberately preserves in-progress `liveHalftime` (including `streamAutoMode`) so
 * refreshing mid-match can NEVER cancel a losing match.
 */
export function compactGameStateForStorage(
  state: GameState,
  options?: { aggressive?: boolean; emergency?: boolean },
): GameState {
  if (!state.season) return state;
  const aggressive = Boolean(options?.aggressive || options?.emergency);
  const emergency = Boolean(options?.emergency);
  const season = state.season;
  const userSquadIds = getAllSquadIds(state.starters, state.bench);
  const preserveDynastyDeltas = Boolean(
    state.dynasty?.isDynastyContinuation ||
      (state.dynasty?.currentSeasonNumber ?? 1) >= 2,
  );
  const preserveStoryDetails = Boolean(state.storyMode);

  const activeLeaguePlayerIds = new Set<string>();
  for (const list of Object.values(season.aiRosters ?? {})) {
    for (const p of list) activeLeaguePlayerIds.add(p.id);
  }
  if (season.ucl?.aiRosters) {
    for (const list of Object.values(season.ucl.aiRosters)) {
      for (const p of list) activeLeaguePlayerIds.add(p.id);
    }
  }

  const compactUserHistory = (history: MatchResult[]) => {
    const keepFullCount = emergency ? 0 : aggressive ? 1 : 3;
    if (history.length <= keepFullCount) return history;
    const cutoff = history.length - keepFullCount;
    return history.map((m, idx) =>
      idx < cutoff
        ? compactMatchResultForStorage(m, {
            keepGoalEventsOnly: !emergency || idx >= history.length - 5,
            keepPlayerRatings: false,
          })
        : m,
    );
  };

  const compactedNewsFeed =
    emergency && season.newsFeed
      ? {
          ...season.newsFeed,
          items: season.newsFeed.items.slice(0, 6),
          ...(season.newsFeed.communityPosts
            ? { communityPosts: season.newsFeed.communityPosts.slice(0, 4) }
            : {}),
        }
      : season.newsFeed;

  const compactOddsSlice = <T extends { round: number }>(
    history: T[] | undefined,
  ): T[] | undefined => {
    if (!history || history.length <= 2) return history;
    if (emergency) {
      return [history[0], history[history.length - 1]];
    }
    if (!aggressive && history.length <= 45) {
      return history;
    }
    const midRound = Math.floor(season.totalRounds / 2);
    const lastIdx = history.length - 1;
    const step = aggressive ? 4 : 2;
    const tailKeep = aggressive ? 3 : 6;
    return history.filter((snap, idx) => {
      if (idx === 0 || idx === lastIdx) return true;
      if (idx >= history.length - tailKeep) return true;
      if (snap.round === midRound) return true;
      return snap.round % step === 0;
    });
  };

  const compactTitleOdds = (
    history: import('../types/game').TitleOddsSnapshot[] | undefined,
    isLeagueStandard: boolean,
  ): import('../types/game').TitleOddsSnapshot[] | undefined => {
    const sliced = compactOddsSlice(history);
    if (!sliced) return sliced;
    return sliced.map((snap) => ({
      round: snap.round,
      ...(snap.label && !isLeagueStandard ? { label: snap.label } : {}),
      entries: snap.entries.map((e) => ({
        ...e,
        shortName: '',
        primaryColor: '',
        ...(snap.round > 0 ? { clubOvr: undefined } : {}),
      })),
    }));
  };

  const compactMvpOdds = (
    history: import('../types/game').MvpOddsSnapshot[] | undefined,
    isLeagueStandard: boolean,
  ): import('../types/game').MvpOddsSnapshot[] | undefined => {
    const sliced = compactOddsSlice(history);
    if (!sliced) return sliced;
    return sliced.map((snap) => ({
      round: snap.round,
      ...(snap.label && !isLeagueStandard ? { label: snap.label } : {}),
      entries: snap.entries.map((e) => ({
        ...e,
        teamName: '',
        teamPrimaryColor: '',
        ...(snap.round > 0 ? { ovr: undefined } : {}),
        ...(e.position !== 'GK' && !e.cleanSheets ? { cleanSheets: undefined } : {}),
      })),
    }));
  };

  const compactedTransferMarket = !season.transferMarket.isOpen
    ? {
        ...season.transferMarket,
        candidates: [],
        incomingOffers: [],
        winterBargainPool: [],
        winterLoanPool: [],
        winterScoutTargets: [],
        winterMegaOffer: null,
        negotiationResult: null,
      }
    : season.transferMarket;

  const compactedMonthlyAwards = season.monthlyAwards
    ? (() => {
        const ma = season.monthlyAwards;
        const maxAwardRound = (season.totalRounds >= 36 ? 36 : 30);
        const stripSnapshots = emergency || season.currentRound >= maxAwardRound;
        return {
          ...ma,
          lastPlayerSnapshot: stripSnapshots ? {} : ma.lastPlayerSnapshot,
          lastStandingsSnapshot: stripSnapshots ? {} : ma.lastStandingsSnapshot,
          ...(emergency
            ? {
                history: ma.history.map((rec) => ({
                  ...rec,
                  potmNominees: rec.potmNominees.slice(0, 1),
                })),
              }
            : {}),
        };
      })()
    : undefined;

  const sanitizedSeason: SeasonState = {
    ...season,
    transferMarket: compactedTransferMarket,
    ...(compactedMonthlyAwards ? { monthlyAwards: compactedMonthlyAwards } : {}),
    youthMatchUpdatedById: undefined,
    roleDevUpdatedById: undefined,
    ...(emergency
      ? {
          titleOddsHistory: undefined,
          mvpOddsHistory: undefined,
          uclTitleOddsHistory: undefined,
          ballonDorOddsHistory: undefined,
          alwaysFaMarket: undefined,
          upcomingTransferHints: null,
          recentMarketNewsCues: [],
          lastPostMatchTacticsReport: null,
          pendingRolePlaystyleToasts: [],
        }
      : {
          ...(season.titleOddsHistory
            ? { titleOddsHistory: compactTitleOdds(season.titleOddsHistory, true) }
            : {}),
          ...(season.mvpOddsHistory
            ? { mvpOddsHistory: compactMvpOdds(season.mvpOddsHistory, true) }
            : {}),
          ...(season.uclTitleOddsHistory
            ? { uclTitleOddsHistory: compactTitleOdds(season.uclTitleOddsHistory, false) }
            : {}),
          ...(season.ballonDorOddsHistory
            ? { ballonDorOddsHistory: compactMvpOdds(season.ballonDorOddsHistory, false) }
            : {}),
        }),
    aiRosters: compactRosterMapForStorage(
      season.aiRosters,
      preserveDynastyDeltas,
      preserveStoryDetails,
    ),
    fixtures: emergency
      ? season.fixtures.filter((f) => !f.played)
      : season.fixtures.map((f) =>
          f.played && f.result
            ? {
                id: f.id,
                round: f.round,
                homeTeamId: f.homeTeamId,
                awayTeamId: f.awayTeamId,
                played: true,
                score: [f.result.homeGoals, f.result.awayGoals] as const,
              }
            : f,
        ),
    otherLeagues: compactOtherLeaguesForLocalStorage(
      season.otherLeagues,
      preserveDynastyDeltas,
      aggressive,
      emergency,
      preserveStoryDetails,
    ),
    allPlayerStats: compactPlayerStatsMapForStorage(
      season.allPlayerStats,
      aggressive,
      emergency ? 40 : undefined,
    ),
    cup: compactCupForLocalStorage(season.cup, emergency),
    cupPlayerStats: compactPlayerStatsMapForStorage(
      season.cupPlayerStats,
      true,
      emergency ? 20 : undefined,
    ),
    ucl: compactUclForLocalStorage(
      season.ucl,
      preserveDynastyDeltas,
      emergency,
      preserveStoryDetails,
    ),
    uclPlayerStats: compactPlayerStatsMapForStorage(
      season.uclPlayerStats,
      true,
      emergency ? 35 : aggressive ? 100 : season.ucl?.completed ? 160 : 220,
    ),
    userMatchHistory: compactUserHistory(season.userMatchHistory),
    userCupMatchHistory: compactUserHistory(season.userCupMatchHistory),
    userUclMatchHistory: compactUserHistory(season.userUclMatchHistory),
    ...(emergency && season.lastUserMatch
      ? {
          lastUserMatch: compactMatchResultForStorage(season.lastUserMatch, {
            keepGoalEventsOnly: true,
            keepPlayerRatings: true,
          }),
        }
      : {}),
    ...(compactedNewsFeed ? { newsFeed: compactedNewsFeed } : {}),
    ...(season.playerConditions
      ? {
          playerConditions: compactConditionsForLocalStorage(
            season.playerConditions,
            userSquadIds,
            activeLeaguePlayerIds,
            aggressive,
          ),
        }
      : {}),
  };

  const sanitizedDynasty = state.dynasty
    ? {
        ...state.dynasty,
        ...(state.dynasty.uclExternalRosters
          ? {
              uclExternalRosters: compactRosterMapForStorage(
                state.dynasty.uclExternalRosters,
                preserveDynastyDeltas,
              ),
            }
          : {}),
      }
    : state.dynasty;

  // v12.64: the season-end handoff (~370K chars: both squads, every league's stats and awards) has one
  // reader, the season summary's UCL qualifier table. It uses season.uclQualifiedSummary first and can
  // rebuild the rest from the season itself, so the copy inside the career save is dropped.
  const keepPhase2Handoff =
    state.phase2Handoff !== null && !season.uclQualifiedSummary && !aggressive;

  return {
    ...state,
    phase2Handoff: keepPhase2Handoff ? state.phase2Handoff : null,
    season: sanitizedSeason,
    ...(sanitizedDynasty ? { dynasty: sanitizedDynasty } : {}),
  };
}

/** v12.61: ceiling for a sale fee relative to market value (real offers reach about +40%). */
const CASH_SELL_MAX_OFFER_RATIO = 1.6;
/** v12.61: summer bids have a €25M floor, so the ceiling never drops below this. */
const CASH_SELL_MIN_CEILING_M = 30;
/** v12.61: lowest fee any real purchase reaches relative to market value. */
const CASH_BUY_MIN_FEE_RATIO = 0.4;

/** Which save slot a state is written to (`null` = not written: hub / setup / career title). */
function resolvePersistSlot(state: GameState): 'story' | 'career' | null {
  if (
    state.phase === 'story_hub' ||
    state.phase === 'story_setup' ||
    (!state.storyMode && state.phase === 'title')
  ) {
    return null;
  }
  return state.storyMode ? 'story' : 'career';
}

/** v12.76 the latest a deferred save waits for an idle moment (ms). */
export const PERSIST_IDLE_TIMEOUT_MS = 600;

export function persistGameStateToStorage(state: GameState): boolean {
  if (typeof window === 'undefined') return false;
  // Never clobber normal career save when browsing Story Hub, Story Setup, or Title screen
  // (explicit RESET_GAME already removes GAME_STORAGE_KEY directly).
  const slot = resolvePersistSlot(state);
  // v12.77 hub / setup / title clear the resume hint, so an explicit exit is never undone by a refresh
  if (slot === null) {
    markLastActiveSlot('none');
    return true;
  }
  const targetKey = slot === 'story' ? STORY_ACTIVE_SAVE_KEY : GAME_STORAGE_KEY;
  const storage = window.localStorage;
  if (!storage) return false;
  const written = (() => {
    try {
      const compact = compactGameStateForStorage(state);
      storage.setItem(targetKey, JSON.stringify(compact));
      return true;
    } catch {
      try {
        const aggressive = compactGameStateForStorage(state, { aggressive: true });
        storage.setItem(targetKey, JSON.stringify(aggressive));
        return true;
      } catch {
        try {
          const emergency = compactGameStateForStorage(state, {
            aggressive: true,
            emergency: true,
          });
          storage.setItem(targetKey, JSON.stringify(emergency));
          return true;
        } catch {
          return false;
        }
      }
    }
  })();
  if (written) {
    markLastActiveSlot(slot);
    if (slot === 'story' && state.storyMode) {
      writeStoryActiveSaveMeta({
        scenarioId: state.storyMode.scenarioId,
        title: state.storyMode.title,
        seasonLabel: state.storyMode.seasonLabel,
        finished: Boolean(state.storyMode.codexRecorded),
      });
    }
  }
  return written;
}

/** v15.7 settles the match a save was left in: the half as it was watched stands, the rest is the record's. */
function settleCutOffMatch(saved: GameState): GameState {
  const slot = saved.storyMode ? 'story' : 'career';
  const live = saved.season?.liveHalftime;
  const watched = live ? readWatchedHalf(slot, live) : null;
  const upToNow = watched
    ? gameReducer(saved, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome: watched } })
    : saved;
  const committed = gameReducer(upToNow, { type: 'COMMIT_LIVE_MATCH' });
  dropWatchedHalf();
  const last = committed.season?.lastUserMatch;
  const seenTo = upToNow.season?.liveHalftime?.livePlayedTo?.minute ?? 0;
  // the last round and the last UCL match go on to a window of their own
  if (last && (committed.phase === 'season' || committed.phase === 'ucl')) keepCutOffResult({ slot, fixtureId: last.fixtureId, hadMore: seenTo < (last.extraTime ? 120 : 90) });
  return committed;
}

export function loadSavedStoryGameState(): GameState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORY_ACTIVE_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !parsed.storyMode || !parsed.season) return null;
    parsed.manager.avatar = normalizeManagerAvatar(parsed.manager.avatar);
    parsed.userClub = normalizeClubProfile(parsed.userClub);
    // Hydrate any missing player attrs cleanly without mapping to 26-27 static DB
    const ensureAttrs = (p: Player | null): Player | null => {
      if (!p) return null;
      return p.attrs ? p : { ...p, attrs: getPlayerAttributes(p) };
    };
    parsed.starters = parsed.starters.map(ensureAttrs);
    parsed.bench = parsed.bench.map(ensureAttrs);
    if (parsed.season.aiRosters) {
      const nextAi: Record<string, Player[]> = {};
      for (const [cid, list] of Object.entries(parsed.season.aiRosters)) {
        nextAi[cid] = list
          .map((pl) => ensureAttrs(pl))
          .filter((pl): pl is Player => pl !== null);
      }
      parsed.season.aiRosters = nextAi;
    }
    const sanitizeClubTactics = (c: Club): Club => ({
      ...c,
      defaultTactic: sanitizeStoryTacticId(c.defaultTactic),
      ...(c.manager
        ? {
            manager: {
              ...c.manager,
              ...(c.manager.preferredTactics
                ? {
                    preferredTactics: c.manager.preferredTactics.map((t) =>
                      sanitizeStoryTacticId(t),
                    ),
                  }
                : {}),
            },
          }
        : {}),
    });
    if (parsed.season.clubs) {
      parsed.season.clubs = parsed.season.clubs.map(sanitizeClubTactics);
    }
    if (parsed.season.ucl) {
      const nextUclAi: Record<string, Player[]> = {};
      if (parsed.season.ucl.aiRosters) {
        for (const [cid, list] of Object.entries(parsed.season.ucl.aiRosters)) {
          nextUclAi[cid] = list
            .map((pl) => ensureAttrs(pl))
            .filter((pl): pl is Player => pl !== null);
        }
      }
      parsed.season.ucl = {
        ...parsed.season.ucl,
        ...(parsed.season.ucl.clubs
          ? { clubs: parsed.season.ucl.clubs.map(sanitizeClubTactics) }
          : {}),
        ...(parsed.season.ucl.aiRosters ? { aiRosters: nextUclAi } : {}),
      };
    }
    if (parsed.storyMode.transferPoolClubs) {
      parsed.storyMode.transferPoolClubs = parsed.storyMode.transferPoolClubs.map(
        (entry) => ({
          ...entry,
          club: sanitizeClubTactics(entry.club),
          roster: entry.roster
            .map((pl) => ensureAttrs(pl))
            .filter((pl): pl is Player => pl !== null),
        }),
      );
    }
    if (parsed.storyMode.uclR16Prepared?.aiRosters) {
      const nextPrepAi: Record<string, Player[]> = {};
      for (const [cid, list] of Object.entries(
        parsed.storyMode.uclR16Prepared.aiRosters,
      )) {
        nextPrepAi[cid] = list
          .map((pl) => ensureAttrs(pl))
          .filter((pl): pl is Player => pl !== null);
      }
      parsed.storyMode.uclR16Prepared = {
        ...parsed.storyMode.uclR16Prepared,
        clubs: parsed.storyMode.uclR16Prepared.clubs.map(sanitizeClubTactics),
        aiRosters: nextPrepAi,
      };
    }
    // Phase 1 migration: single winter transfer window ([17] / [19]) and backfill FA/loan pools
    const winterWindows = getSingleWinterTransferWindows(parsed.season.totalRounds);
    const hadOldThreeWindows =
      !Array.isArray(parsed.season.transferWindows) ||
      parsed.season.transferWindows.length !== 1 ||
      parsed.season.transferWindows[0] !== winterWindows[0];
    if (hadOldThreeWindows) {
      const oldCompleted = parsed.season.transferMarket?.completedWindows ?? [];
      const winterDone =
        oldCompleted.includes(2) ||
        (parsed.season.currentRound > winterWindows[0] && !parsed.season.transferMarket?.isOpen);
      parsed.season.transferWindows = winterWindows;
      if (parsed.season.transferMarket) {
        parsed.season.transferMarket.completedWindows = winterDone ? [1] : [];
      }
    }
    if (!Array.isArray(parsed.season.freeAgentPool)) {
      parsed.season.freeAgentPool = [];
    }
    if (!Array.isArray(parsed.season.releasedToFaIds)) {
      parsed.season.releasedToFaIds = [];
    }
    if (!Array.isArray(parsed.season.loanedIn)) {
      parsed.season.loanedIn = [];
    }
    const hasPromotedHomegrown = [...parsed.starters, ...parsed.bench].some(
      (p) => Boolean(p && (p.isHomegrownYouth || p.isYouthAcademy)),
    );
    if (
      !Array.isArray(parsed.season.academyYouth) ||
      (parsed.season.academyYouth.length === 0 && !hasPromotedHomegrown)
    ) {
      parsed.season.academyYouth = generateOpeningAcademyYouth({
        leagueId: parsed.season.leagueId,
        userClubName: parsed.userClub?.name ?? '구단',
        seasonNumber: parsed.season.seasonNumber ?? 1,
        managerTraitId: parsed.manager?.traitId ?? null,
        userSquad: [...(parsed.starters ?? []), ...(parsed.bench ?? [])],
      });
    }
    if (!Array.isArray(parsed.season.academyGrowthEvents)) {
      parsed.season.academyGrowthEvents = [];
    }
    if (typeof parsed.season.faSigningsUsed !== 'number') {
      parsed.season.faSigningsUsed = 0;
    }
    if (!Array.isArray(parsed.season.userReleasedFaIds)) {
      parsed.season.userReleasedFaIds = [...(parsed.season.releasedToFaIds ?? [])];
    }
    if (!Array.isArray(parsed.season.acquiredInCurrentWindowIds)) {
      parsed.season.acquiredInCurrentWindowIds = [];
    }
    if (!Array.isArray(parsed.season.faDramaShockHints)) {
      parsed.season.faDramaShockHints = [];
    }
    if (!Array.isArray(parsed.season.youthMatchGrowthEvents)) {
      parsed.season.youthMatchGrowthEvents = [];
    }
    if (parsed.season.ucl?.stage === 'special_transfer') {
      parsed.season.ucl = {
        ...parsed.season.ucl,
        stage: parsed.season.ucl.isDirectR16 ? 'r16' : 'league_phase',
      };
      if (parsed.season.transferMarket?.isUclSpecial) {
        parsed.season.transferMarket = createClosedTransferState(
          parsed.season.transferMarket.completedWindows,
          parsed.season.transferMarket.history,
          parsed.season.transferMarket.tradeHistory ?? [],
        );
      }
    }
    const latestMeta = getStoryScenarioMeta(parsed.storyMode.scenarioId);
    parsed.storyMode.transferRule = latestMeta.transferRule;
    parsed.storyMode.transferRuleLabel = latestMeta.transferRuleLabel;
    parsed.storyMode.transferRuleReason = latestMeta.transferRuleReason;
    parsed.storyMode.winterMaxSignings = undefined;
    parsed.storyMode.allowUclTransferWindow = false;
    if (
      parsed.storyMode.missionTargets &&
      Object.keys(parsed.storyMode.missionTargets).length === 0
    ) {
      parsed.storyMode.missionKeyPlayerIds = [];
    }
    if (parsed.season.budgetState) {
      parsed.season.budgetState = {
        ...parsed.season.budgetState,
        window1MaxAttempts: 3,
        window2MaxAttempts: 3,
        window3MaxAttempts: 3,
      };
    }
    // Purge any stale modern/generated incoming offers or rolled clubs from pre-v10.1.1 open transfer windows
    if (parsed.season.transferMarket?.isOpen) {
      const hasIncomingLeak = (
        parsed.season.transferMarket.incomingOffers ?? []
      ).some(
        (off) =>
          !isStoryEraClubId(off.club.id) ||
          off.aiOffersPlayers.some(
            (p) => Boolean(p.isGenerated) || !isStoryEraPlayerId(p.id),
          ),
      );
      const hasRolledLeak = (
        parsed.season.transferMarket.rolledClubs ?? []
      ).some(
        (rc) =>
          rc.isLegendSlot ||
          !rc.club ||
          !isStoryEraClubId(rc.club.id) ||
          (rc.squad ?? []).some(
            (tp) => Boolean(tp.player.isGenerated) || !isStoryEraPlayerId(tp.player.id),
          ),
      );
      const needsAttemptUpgrade =
        parsed.season.transferMarket.maxAttempts < 3;
      if (hasIncomingLeak || hasRolledLeak || needsAttemptUpgrade) {
        const userRank = getUserRank(parsed.season.standings, USER_CLUB_ID);
        const usedAttempts = Math.max(
          0,
          parsed.season.transferMarket.maxAttempts -
            parsed.season.transferMarket.attemptsRemaining,
        );
        parsed.season.transferMarket = {
          ...parsed.season.transferMarket,
          ...(needsAttemptUpgrade
            ? {
                maxAttempts: 3,
                attemptsRemaining: Math.max(0, 3 - usedAttempts),
              }
            : {}),
          ...(hasRolledLeak ? { rolledClubs: [], selectedClubIndex: null } : {}),
          ...(hasIncomingLeak
            ? {
                incomingOffers: generateIncomingTradeOffers({
                  windowIndex: parsed.season.transferMarket.windowIndex,
                  currentRound: parsed.season.currentRound,
                  userLeagueId: parsed.season.leagueId,
                  userRank,
                  userStarters: parsed.starters,
                  userBench: parsed.bench,
                  standings: parsed.season.standings,
                  otherLeagues: parsed.season.otherLeagues,
                  aiRosters: parsed.season.aiRosters,
                  allPlayerStats: parsed.season.allPlayerStats,
                  conditionMap: parsed.season.playerConditions,
                  departedPlayerIds: parsed.season.departedPlayerIds ?? [],
                  storyTransferPool: parsed.storyMode.transferPoolClubs,
                }),
              }
            : {}),
        };
      }
    }
    // v10.3.0: Backfill focused-dev, premonition, adaptation, and stint fields for legacy story saves
    if (!Array.isArray(parsed.season.focusedDevelopmentPlayerIds)) {
      parsed.season.focusedDevelopmentPlayerIds = [];
    }
    if (!parsed.season.awakeningProgressByPlayerId) {
      parsed.season.awakeningProgressByPlayerId = {};
    }
    if (!parsed.season.awakeningPremonitions) {
      parsed.season.awakeningPremonitions = {};
    }
    if (!Array.isArray(parsed.season.pendingPremonitionAlerts)) {
      parsed.season.pendingPremonitionAlerts = [];
    }
    if (!parsed.season.playerAdaptationMatches) {
      parsed.season.playerAdaptationMatches = {};
    }
    parsed.season.allPlayerStats = normalizeLegacyPlayerStatsMap(
      parsed.season.allPlayerStats,
    );
    parsed.season.cupPlayerStats = normalizeLegacyPlayerStatsMap(
      parsed.season.cupPlayerStats,
    );
    parsed.season.uclPlayerStats = normalizeLegacyPlayerStatsMap(
      parsed.season.uclPlayerStats,
    );

    const migratedStory = migrateYouthAndFaOnSaveLoad(parsed);
    migratedStory.teamStyle = sanitizeTeamStyleTweaks(migratedStory.teamStyle);
    migratedStory.playerTactics = sanitizePlayerTactics(
      migratedStory.playerTactics,
      migratedStory.starters,
      migratedStory.bench,
      { includeBench: Boolean(migratedStory.season?.liveHalftime) },
    );
    if (migratedStory.season?.liveHalftime) {
      const committed = settleCutOffMatch(migratedStory);
      persistGameStateToStorage(committed);
      return committed;
    }
    return migratedStory;
  } catch {
    return null;
  }
}

/**
 * v12.6.2 Unified Save-Load Migration & Self-Heal:
 * 1) Normalizes legacy Homegrown Youth synergy fields (`GB-ENG` -> `GB`, `club 아카데미` -> `userClub.name`, `leagueId`, `playstyles`, `attrs`).
 * 2) Backfills cumulative `usedYouthNames` registry across `state`, `season`, and `dynasty`.
 * 3) Normalizes `academyGrowthEvents` & `youthMatchGrowthEvents` with strict `season` & `phase` stamps,
 *    isolating prior-season/offseason logs out of active in-season `season.academyGrowthEvents`.
 * 4) Purifies `freeAgentPool` & `alwaysFaMarket` (auto-purging abnormal OVR 82+ general FA & invalid €0 OVR 77+ slots)
 *    while preserving `assertGlobalRosterIntegrity` (0% duplicates).
 */
/** v12.48.0: OVR this far above the sub-attribute OVR on a saved player is the old patch roll-back. */
const UNDERSTATED_ATTRS_REPAIR_GAP = 3;

/**
 * v12.48.0 save repair: before v12.48 a stale match-day growth snapshot was re-applied over every
 * awakening / later growth, so a player kept his higher OVR while his sub-attributes slid back. An
 * awakened player gets the awakening gains re-added onto the sheet he has now; anybody still short is
 * raised to his OVR (no stat ever goes down).
 */
function repairUnderstatedSubAttributes(p: Player): Player {
  if (p.isLegend) return p;
  const gapOf = (pl: Player) =>
    pl.ovr - computePositionWeightedAttributeOvr(pl, getPlayerAttributes(pl));
  if (gapOf(p) < UNDERSTATED_ATTRS_REPAIR_GAP) return p;
  let next = p;
  const rec = p.awakening;
  if (rec && typeof rec.originalOvr === 'number') {
    const preAwakening: Player = { ...p, ovr: rec.originalOvr, awakening: undefined };
    // Only when the sheet still reads as the pre-awakening player (the gains were the part lost)
    if (Math.abs(gapOf(preAwakening)) <= 2) {
      const reAwakened = applyAwakeningToPlayer(preAwakening, rec);
      if (reAwakened.attrs) next = { ...p, attrs: reAwakened.attrs };
    }
  }
  return gapOf(next) >= UNDERSTATED_ATTRS_REPAIR_GAP
    ? rebaseAttributesToOvr(next, { raiseOnly: true })
    : next;
}

function migrateYouthAndFaOnSaveLoad(parsed: GameState): GameState {
  if (!parsed.season) return parsed;
  const userClubName = parsed.userClub?.name ?? '구단';
  const leagueId = parsed.season.leagueId;
  const currentSeason = parsed.season.seasonNumber ?? parsed.dynasty?.currentSeasonNumber ?? 1;
  const midRound =
    parsed.season.transferWindows?.[0] ?? Math.floor((parsed.season.totalRounds || 38) / 2);
  const normCtx = { userClubName, leagueId };
  // v12.77: story squads carry hand-written scenario sheets (03-04 Cole, 18-19 Kane …) that sit a
  // few points under their OVR by design; the legacy repair raised them on the first reload only.
  const repairSheet = parsed.storyMode
    ? (p: Player) => p
    : repairUnderstatedSubAttributes;

  const normStarters = parsed.starters.map((p) =>
    p ? repairSheet(normalizeHomegrownYouthPlayer(p, normCtx)) : null,
  );
  const normBench = parsed.bench.map((p) =>
    p ? repairSheet(normalizeHomegrownYouthPlayer(p, normCtx)) : null,
  );
  const normAcademy = (parsed.season.academyYouth ?? []).map((p) =>
    normalizeHomegrownYouthPlayer(p, normCtx),
  );

  const normalizedAcademyEvents = (parsed.season.academyGrowthEvents ?? []).map(
    normalizeAcademyGrowthEvent,
  );
  const isolatedSeasonAcademyEvents =
    parsed.phase === 'offseason'
      ? normalizedAcademyEvents
      : filterInSeasonAcademyEvents(normalizedAcademyEvents, currentSeason);

  const normalizedMatchEvents = (parsed.season.youthMatchGrowthEvents ?? [])
    .map((ev) => normalizeYouthMatchGrowthEvent(ev, currentSeason, midRound))
    .filter((ev) => ev.season === currentSeason);

  const usedYouthNames = mergeUsedYouthNames(parsed.usedYouthNames, [
    ...(parsed.season.usedYouthNames ?? []),
    ...(parsed.dynasty?.usedYouthNames ?? []),
    ...normAcademy.map((p) => p.name),
    ...[...normStarters, ...normBench]
      .filter((p): p is Player => Boolean(p && isHomegrownYouthPlayer(p)))
      .map((p) => p.name),
    ...(parsed.season.freeAgentPool ?? [])
      .filter((p) => isHomegrownYouthPlayer(p))
      .map((p) => p.name),
  ]);

  let nextDynasty = parsed.dynasty;
  if (nextDynasty) {
    const normDynAcademy = (nextDynasty.academyYouth ?? normAcademy).map((p) =>
      normalizeHomegrownYouthPlayer(p, normCtx),
    );
    const normDynEvents = (
      nextDynasty.academyGrowthEvents ?? normalizedAcademyEvents
    ).map(normalizeAcademyGrowthEvent);
    const nextOff = nextDynasty.offseason
      ? {
          ...nextDynasty.offseason,
          youthCandidates: (nextDynasty.offseason.youthCandidates ?? []).map((c) => ({
            ...c,
            player: normalizeHomegrownYouthPlayer(c.player, normCtx),
          })),
          ...(nextDynasty.offseason.academyOffseasonEvents
            ? {
                academyOffseasonEvents: nextDynasty.offseason.academyOffseasonEvents.map(
                  normalizeAcademyGrowthEvent,
                ),
              }
            : {}),
        }
      : nextDynasty.offseason;

    nextDynasty = {
      ...nextDynasty,
      academyYouth: normDynAcademy,
      academyGrowthEvents: normDynEvents,
      usedYouthNames,
      offseason: nextOff,
    };
  }

  const normalizedState: GameState = {
    ...parsed,
    usedYouthNames,
    starters: normStarters,
    bench: normBench,
    season: {
      ...parsed.season,
      academyYouth: normAcademy,
      academyGrowthEvents: isolatedSeasonAcademyEvents,
      youthMatchGrowthEvents: normalizedMatchEvents,
      usedYouthNames,
      clubhouseState: normalizeClubhouseState(parsed.season.clubhouseState),
    },
    ...(nextDynasty !== undefined ? { dynasty: nextDynasty } : {}),
  };

  // Always run FA sanitization on load to auto-purge legacy abnormal OVR 82+ general FA & invalid €0 OVR 77+ slots
  // v12.89: ...and players the user already let go before this version
  const sanitized = syncOrRotateAlwaysFaMarket(
    settleQuarantinedFreeAgents(rebuildUserDeparturesFromLegacySave(normalizedState)),
    { sanitizeOnly: true },
  );
  return sanitized.dynasty && sanitized.season
    ? {
        ...sanitized,
        dynasty: {
          ...sanitized.dynasty,
          freeAgentPool: sanitized.season.freeAgentPool ?? [],
          releasedToFaIds: sanitized.season.releasedToFaIds ?? [],
          userReleasedFaIds: sanitized.season.userReleasedFaIds ?? [],
        },
      }
    : sanitized;
}

export function loadSavedGameState(): GameState {
  let raw: string | null = null;
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createInitialState();
    }
    // v13.1.0: nothing ever read this copy of the season end; removing it gives its space back to the save
    clearPhase2Handoff();
    raw = window.localStorage.getItem(GAME_STORAGE_KEY);
    if (!raw) return hydrateWithPersistedProfile(createInitialState());
    const parsed = JSON.parse(raw) as GameState;
    if (
      parsed &&
      parsed.phase &&
      parsed.manager &&
      Array.isArray(parsed.starters)
    ) {
      // Backfill v2.3/v2.4/v10.1.8 manager & club profile fields for existing saves
      if (typeof parsed.manager.name !== 'string') {
        parsed.manager.name = DEFAULT_MANAGER_NAME;
      }
      parsed.manager.avatar = normalizeManagerAvatar(parsed.manager.avatar);
      parsed.userClub = normalizeClubProfile(parsed.userClub);
      if (
        !Array.isArray(parsed.draftLeaguePool) ||
        parsed.draftLeaguePool.length === 0
      ) {
        parsed.draftLeaguePool = [...ALL_LEAGUE_IDS];
      }
      // v12.89: a save without a (valid) club tier keeps the economy it was started with
      if (!isClubTier(parsed.clubTier)) {
        delete parsed.clubTier;
        if (parsed.season) delete parsed.season.clubBusiness;
      }
      if (parsed.season?.clubBusiness) {
        parsed.season.clubBusiness = restoreUnreadFlags(parsed.season.clubBusiness);
      }
      if (parsed.season && parsed.season.managerInbox !== undefined) {
        const inbox = sanitizeInboxState(parsed.season.managerInbox);
        if (inbox) parsed.season.managerInbox = inbox;
        else delete parsed.season.managerInbox;
      }
      if (parsed.dynasty?.rivalries !== undefined) {
        const rivalries = sanitizeRivalryState(parsed.dynasty.rivalries);
        if (rivalries) parsed.dynasty.rivalries = rivalries;
        else delete parsed.dynasty.rivalries;
      }
      if (parsed.dynasty?.alumni !== undefined) {
        const alumni = sanitizeAlumni(parsed.dynasty.alumni);
        if (alumni) parsed.dynasty.alumni = alumni;
        else delete parsed.dynasty.alumni;
      }
      if (parsed.dynasty?.newsDeck !== undefined) {
        const newsDeck = sanitizeNewsDeck(parsed.dynasty.newsDeck);
        if (newsDeck) parsed.dynasty.newsDeck = newsDeck;
        else delete parsed.dynasty.newsDeck;
      }

      // Re-canonicalize squad players against static catalog & reject duplicate player IDs.
      // Preserve verified v9.0 permanent potential awakenings onto fresh clones (never mutating static DB).
      const rawAwakenedMap =
        parsed.season?.awakenedPlayers &&
        typeof parsed.season.awakenedPlayers === 'object'
          ? parsed.season.awakenedPlayers
          : {};
      const validAwakenedMap: Record<string, PlayerAwakeningRecord> = {};
      let validAwakenedCount = 0;
      // v11.3.0: `season.awakenedPlayers` is the CURRENT season's list only. Lifetime awakenings stay on the
      // player (boost + ember frame) but must never be re-inserted into this season's list on reload.
      const loadSeasonNumber = (parsed.season?.seasonNumber ??
        parsed.dynasty?.currentSeasonNumber ??
        1) as 1 | 2 | 3;
      const loadSnapshots = Array.isArray(parsed.dynasty?.seasonSnapshots)
        ? parsed.dynasty.seasonSnapshots
        : [];
      const priorLifetimeAwakenedIds = new Set<string>(
        Array.isArray(parsed.dynasty?.lifetimeAwakenedPlayerIds)
          ? parsed.dynasty.lifetimeAwakenedPlayerIds
          : [],
      );
      const repairAwakeningSeason = (
        playerId: string,
        rec: PlayerAwakeningRecord,
        fromSeasonMap: boolean,
      ): PlayerAwakeningRecord => {
        const inferred = inferAwakeningSeasonFromSnapshots(playerId, rec, loadSnapshots);
        if (inferred.awakenedSeasonNumber !== undefined || loadSeasonNumber === 1) {
          return inferred;
        }
        // Unstamped record in Season 2/3 with no snapshot evidence: the dynasty's lifetime list only
        // holds earlier seasons' awakenings until the current season ends.
        if (fromSeasonMap && !priorLifetimeAwakenedIds.has(playerId)) {
          return { ...inferred, awakenedSeasonNumber: loadSeasonNumber };
        }
        return inferred;
      };

      const preserveDynastyDeltas = Boolean(
        parsed.dynasty?.isDynastyContinuation ||
          (parsed.dynasty?.currentSeasonNumber ?? 1) >= 2 ||
          (parsed.season?.seasonNumber ?? 1) >= 2 ||
          parsed.phase === 'offseason',
      );

      // Self-heal mid-offseason saves whose user squad was previously reverted to Season 1 catalog stats on reload.
      const offseasonChangeById = new Map<
        string,
        { oldOvr: number; newOvr: number; newAge: number; newStamina: number }
      >();
      const offseasonSnapshotById = new Map<string, Player>();
      if (parsed.phase === 'offseason' && parsed.dynasty?.offseason) {
        const off = parsed.dynasty.offseason;
        for (const ch of off.agingReport?.userChanges ?? []) {
          if (!ch.retired) {
            offseasonChangeById.set(ch.playerId, {
              oldOvr: ch.oldOvr,
              newOvr: ch.newOvr,
              newAge: ch.newAge,
              newStamina: ch.newStamina,
            });
          }
        }
        for (const exp of off.expiringContracts ?? []) {
          if (exp?.player?.id) offseasonSnapshotById.set(exp.player.id, exp.player);
        }
        for (const bid of off.bigClubBids ?? []) {
          if (bid?.player?.id && !offseasonSnapshotById.has(bid.player.id)) {
            offseasonSnapshotById.set(bid.player.id, bid.player);
          }
        }
      }

      const repairRevertedOffseasonPlayer = (player: Player): Player => {
        const ch = offseasonChangeById.get(player.id);
        if (!ch) return player;
        if (player.ovr === ch.newOvr && getPlayerAge(player) === ch.newAge) {
          return player;
        }
        const snap = offseasonSnapshotById.get(player.id);
        if (snap && snap.ovr === ch.newOvr) {
          const restored: Player = {
            ...player,
            ovr: snap.ovr,
            age: snap.age ?? ch.newAge,
            att: snap.att,
            mid: snap.mid,
            def: snap.def,
            stamina: snap.stamina,
            ...(snap.attrs ? { attrs: snap.attrs } : {}),
            ...(snap.isRetiringThisSeason ? { isRetiringThisSeason: true } : {}),
          };
          return restored.attrs
            ? restored
            : { ...restored, attrs: getPlayerAttributes(restored) };
        }
        if (player.ovr === ch.oldOvr) {
          return applyOffseasonDeltaToPlayer({
            player,
            newAge: ch.newAge,
            ovrDelta: ch.newOvr - player.ovr,
            staminaDelta: ch.newStamina - player.stamina,
            phyDelta: Math.max(0, ch.newOvr - player.ovr),
          });
        }
        return player;
      };

      const seenSquadIds = new Set<string>();
      // v11.5.0: awakening belongs to the user's club only. Records that originated at another club
      // (pre-v11.5 offseason breakouts carried in by a signing) become plain grown stats on load.
      const foreignAwakeningIds = new Set<string>();
      const sanitizeSquadSlot = (slot: Player | null): Player | null => {
        if (!slot) return null;
        const p = dropForeignAwakeningFromUserPlayer(slot);
        if (p !== slot) foreignAwakeningIds.add(slot.id);
        // v12.91.0: what role training added this season is on his own copy only, in season 1 as well
        const keepOwnStats =
          preserveDynastyDeltas ||
          (p.roleDev?.careerStatGains ?? 0) > 0 ||
          (p.roleDev?.seasonOvrGain ?? 0) > 0;
        const fromCatalog = hydratePlayerFromCatalog(p, keepOwnStats);
        if (!fromCatalog || seenSquadIds.has(fromCatalog.id)) return null;
        const hydrated = keepSquadOnlyFields(p, fromCatalog);
        seenSquadIds.add(hydrated.id);
        const mapRec =
          p.awakeningSpent || isForeignAwakeningRecord(rawAwakenedMap[hydrated.id])
            ? undefined
            : rawAwakenedMap[hydrated.id];
        // A season-stamped record on the player wins over an unstamped copy in the season map.
        const rawRec =
          p.awakening?.awakenedSeasonNumber !== undefined ? p.awakening : (mapRec ?? p.awakening);
        const canonicalBase = !hydrated.isGenerated
          ? CANONICAL_PLAYERS_BY_ID.get(hydrated.id)
          : undefined;
        const awakeningBaseline =
          keepOwnStats && p.awakening && typeof rawRec?.originalOvr === 'number'
            ? { ovr: rawRec.originalOvr, isLegend: hydrated.isLegend }
            : (canonicalBase ?? hydrated);
        if (!rawRec || !isValidAwakeningRecord(awakeningBaseline, rawRec)) {
          // A returning player the user already awakened once keeps the lifetime lock without the record.
          const lockedReturnee =
            !hydrated.awakening &&
            !foreignAwakeningIds.has(hydrated.id) &&
            priorLifetimeAwakenedIds.has(hydrated.id);
          return repairRevertedOffseasonPlayer(
            lockedReturnee ? { ...hydrated, awakeningSpent: true } : hydrated,
          );
        }
        const rec = repairAwakeningSeason(
          hydrated.id,
          rawRec,
          Boolean(mapRec),
        );
        const applyOrPreserveAwakening = (target: Player): Player => {
          // If dynasty evolution was preserved on a player that already had awakening baked in,
          // keep the evolved stats (e.g. post-awakening offseason growth) and only stamp `awakening`.
          if (keepOwnStats && target.awakening) {
            return stampAwakeningGrowthLog({ ...target, awakening: rec }, loadSeasonNumber);
          }
          return stampAwakeningGrowthLog(applyAwakeningToPlayer(target, rec), loadSeasonNumber);
        };
        if (!isAwakeningRecordFromSeason(rec, loadSeasonNumber)) {
          // Earlier-season awakening: keep the permanent boost, never list it as this season's.
          return repairRevertedOffseasonPlayer(applyOrPreserveAwakening(hydrated));
        }
        if (validAwakenedCount < AWAKENING_MAX_VALID_PER_TEAM) {
          validAwakenedCount += 1;
          validAwakenedMap[hydrated.id] = rec;
          return repairRevertedOffseasonPlayer(applyOrPreserveAwakening(hydrated));
        }
        return repairRevertedOffseasonPlayer(hydrated);
      };
      parsed.starters = parsed.starters.map(sanitizeSquadSlot);
      if (Array.isArray(parsed.bench)) {
        parsed.bench = parsed.bench.map(sanitizeSquadSlot);
      }
      if (foreignAwakeningIds.size > 0 && parsed.dynasty) {
        if (Array.isArray(parsed.dynasty.lifetimeAwakenedPlayerIds)) {
          parsed.dynasty.lifetimeAwakenedPlayerIds =
            parsed.dynasty.lifetimeAwakenedPlayerIds.filter(
              (id) => !foreignAwakeningIds.has(id),
            );
        }
        if (Array.isArray(parsed.dynasty.seasonSnapshots)) {
          parsed.dynasty.seasonSnapshots = parsed.dynasty.seasonSnapshots.map((snap) => ({
            ...snap,
            ...(snap.startersSnapshot
              ? { startersSnapshot: snap.startersSnapshot.map(dropForeignAwakeningFromUserPlayer) }
              : {}),
            ...(snap.benchSnapshot
              ? { benchSnapshot: snap.benchSnapshot.map(dropForeignAwakeningFromUserPlayer) }
              : {}),
          }));
        }
      }
      if (parsed.phase === 'offseason' && parsed.season) {
        parsed.season.playerConditions = {};
      }

      if (parsed.dynasty?.uclExternalRosters) {
        parsed.dynasty.uclExternalRosters = hydrateDynastyExternalRosters(
          parsed.dynasty.uclExternalRosters,
        );
      }

      if (parsed.season) {
        if (!Array.isArray(parsed.season.departedPlayerIds)) {
          parsed.season.departedPlayerIds = [];
        }
        const savedOwnedIds = new Set<string>(seenSquadIds);
        const savedExcludeIds = new Set<string>([
          ...savedOwnedIds,
          ...parsed.season.departedPlayerIds,
        ]);

        parsed.season.aiRosters = sanitizeRosterMapForUser({
          rosters: hydrateRosterMapFromCatalog(parsed.season.aiRosters),
          clubs: parsed.season.clubs ?? [],
          defaultLeagueId: parsed.season.leagueId,
          ownedIds: savedOwnedIds,
          excludeIds: savedExcludeIds,
        });
        if (!parsed.season.otherLeagues) {
          const initOther = createOtherLeaguesState(
            parsed.season.leagueId,
            savedExcludeIds,
            Math.random,
            16,
          );
          parsed.season.otherLeagues = advanceOtherLeaguesToProgress(
            initOther,
            parsed.season.currentRound,
            parsed.season.totalRounds,
            Math.random,
            savedExcludeIds,
          );
        } else {
          for (const lg of Object.values(parsed.season.otherLeagues)) {
            if (lg && lg.aiRosters) {
              lg.aiRosters = sanitizeRosterMapForUser({
                rosters: hydrateRosterMapFromCatalog(lg.aiRosters),
                clubs: lg.clubs ?? [],
                defaultLeagueId: lg.leagueId,
                ownedIds: savedOwnedIds,
                excludeIds: savedExcludeIds,
              });
            }
          }
        }
        // Backfill Phase 2 fields for older v5 saves
        if (parsed.season.cup === undefined) parsed.season.cup = null;
        if (!parsed.season.cupPlayerStats) parsed.season.cupPlayerStats = {};
        if (!Array.isArray(parsed.season.userCupMatchHistory)) {
          parsed.season.userCupMatchHistory = [];
        }
        if (parsed.season.ucl === undefined) {
          parsed.season.ucl = null;
        } else if (parsed.season.ucl) {
          const uclLeagueByClubId = new Map<string, LeagueId>();
          for (const t of parsed.season.ucl.teams ?? []) {
            if (t.originLeagueId !== 'other') {
              uclLeagueByClubId.set(t.club.id, t.originLeagueId);
            }
          }
          parsed.season.ucl.aiRosters = sanitizeRosterMapForUser({
            rosters: hydrateRosterMapFromCatalog(parsed.season.ucl.aiRosters),
            clubs: parsed.season.ucl.clubs ?? [],
            leagueIdByClubId: uclLeagueByClubId,
            defaultLeagueId: parsed.season.leagueId,
            ownedIds: savedOwnedIds,
            excludeIds: savedExcludeIds,
          });
        }
        if (!parsed.season.uclPlayerStats) parsed.season.uclPlayerStats = {};
        if (!Array.isArray(parsed.season.userUclMatchHistory)) {
          parsed.season.userUclMatchHistory = [];
        }
        if (!parsed.season.achievementTrackers) {
          parsed.season.achievementTrackers = createInitialTrackers();
        }
        if (parsed.season.seasonScore === undefined) {
          parsed.season.seasonScore = null;
        }
        if (parsed.season.cupChampionCelebrated === undefined) {
          parsed.season.cupChampionCelebrated = false;
        }
        // Backfill v9.0 Season Depth fields for legacy saves (zero-breakage fallback)
        if (!parsed.season.budgetState) {
          parsed.season.budgetState = createDefaultSeasonBudgetState();
        }
        if (!parsed.season.tacticalAdaptation) {
          parsed.season.tacticalAdaptation = createInitialTacticalAdaptationState();
        }
        if (!parsed.season.staffCoach) {
          parsed.season.staffCoach = createInitialStaffCoachState();
        }
        parsed.season.awakenedPlayers = validAwakenedMap;
        if (!Array.isArray(parsed.season.pendingAwakeningAlerts)) {
          parsed.season.pendingAwakeningAlerts = [];
        }
        // Backfill v10.3.0 Core Depth fields for legacy saves (zero-breakage fallback)
        if (!Array.isArray(parsed.season.focusedDevelopmentPlayerIds)) {
          parsed.season.focusedDevelopmentPlayerIds = [];
        }
        if (!parsed.season.awakeningProgressByPlayerId) {
          parsed.season.awakeningProgressByPlayerId = {};
        }
        if (!parsed.season.awakeningPremonitions) {
          parsed.season.awakeningPremonitions = {};
        }
        if (!Array.isArray(parsed.season.pendingPremonitionAlerts)) {
          parsed.season.pendingPremonitionAlerts = [];
        }
        if (!parsed.season.playerAdaptationMatches) {
          parsed.season.playerAdaptationMatches = {};
        }
        // Backfill v11.4.0 Club Economy & Squad Continuity fields for legacy saves (zero-breakage fallback)
        if (typeof parsed.season.pendingCommercialRevenueM !== 'number') {
          parsed.season.pendingCommercialRevenueM = 0;
        }
        if (typeof parsed.season.commercialTicketDeltaM !== 'number') {
          parsed.season.commercialTicketDeltaM = 0;
        }
        if (!Array.isArray(parsed.season.commercialDecisionLogs)) {
          parsed.season.commercialDecisionLogs = [];
        }
        if (typeof parsed.season.commercialEventsTriggeredCount !== 'number') {
          parsed.season.commercialEventsTriggeredCount =
            parsed.season.commercialDecisionLogs.length;
        }
        if (typeof parsed.season.matchesSinceLastCommercialEvent !== 'number') {
          parsed.season.matchesSinceLastCommercialEvent = 0;
        }
        const phoneNews = sanitizePhoneNews(parsed.season.pendingPhoneNews);
        if (phoneNews) parsed.season.pendingPhoneNews = phoneNews;
        else delete parsed.season.pendingPhoneNews;
        if (!Array.isArray(parsed.season.pendingCommercialNews)) {
          parsed.season.pendingCommercialNews = [];
        }
        if (typeof parsed.season.seasonTurnoverCount !== 'number') {
          parsed.season.seasonTurnoverCount =
            (parsed.season.transferMarket?.history?.length ?? 0) +
            (parsed.season.transferMarket?.tradeHistory?.reduce(
              (sum, t) => sum + t.sentPlayers.length,
              0,
            ) ?? 0);
        }
        if (!Array.isArray(parsed.season.departedCorePlayers)) {
          parsed.season.departedCorePlayers = [];
        }
        if (!Array.isArray(parsed.season.seasonOriginalSquadIds)) {
          parsed.season.seasonOriginalSquadIds = Array.from(seenSquadIds);
        }
        // Migrate legacy v2.4 `user::${id}` stat keys into unified single-player keys & backfill clubStints
        parsed.season.allPlayerStats = normalizeLegacyPlayerStatsMap(
          parsed.season.allPlayerStats,
        );
        parsed.season.cupPlayerStats = normalizeLegacyPlayerStatsMap(
          parsed.season.cupPlayerStats,
        );
        parsed.season.uclPlayerStats = normalizeLegacyPlayerStatsMap(
          parsed.season.uclPlayerStats,
        );
        // Phase 1 backward-compatible migration for legacy saves missing cash-transfer & integrity fields
        const winterWindows = getSingleWinterTransferWindows(parsed.season.totalRounds);
        if (
          !Array.isArray(parsed.season.transferWindows) ||
          parsed.season.transferWindows.length !== 1 ||
          parsed.season.transferWindows[0] !== winterWindows[0]
        ) {
          const oldCompleted = parsed.season.transferMarket?.completedWindows ?? [];
          const winterDone =
            oldCompleted.includes(2) ||
            (parsed.season.currentRound > winterWindows[0] &&
              !parsed.season.transferMarket?.isOpen);
          parsed.season.transferWindows = winterWindows;
          if (parsed.season.transferMarket) {
            parsed.season.transferMarket.completedWindows = winterDone ? [1] : [];
          }
        }
        if (!Array.isArray(parsed.season.freeAgentPool)) {
          parsed.season.freeAgentPool = [];
        }
        if (!Array.isArray(parsed.season.releasedToFaIds)) {
          parsed.season.releasedToFaIds = [];
        }
        if (!Array.isArray(parsed.season.loanedIn)) {
          parsed.season.loanedIn = [];
        }
        if (!Array.isArray(parsed.season.academyYouth)) {
          parsed.season.academyYouth = generateOpeningAcademyYouth({
            leagueId: parsed.season.leagueId,
            userClubName: parsed.userClub?.name ?? '구단',
            seasonNumber: parsed.season.seasonNumber ?? 1,
            managerTraitId: parsed.manager?.traitId ?? null,
            userSquad: [...(parsed.starters ?? []), ...(parsed.bench ?? [])],
          });
        }
        if (!Array.isArray(parsed.season.academyGrowthEvents)) {
          parsed.season.academyGrowthEvents = [];
        }
        if (!Array.isArray(parsed.season.acquiredInCurrentWindowIds)) {
          parsed.season.acquiredInCurrentWindowIds = [];
        }
        if (!Array.isArray(parsed.season.faDramaShockHints)) {
          parsed.season.faDramaShockHints = [];
        }
        if (!Array.isArray(parsed.season.youthMatchGrowthEvents)) {
          parsed.season.youthMatchGrowthEvents = [];
        }
        if (typeof parsed.season.faSigningsUsed !== 'number') {
          parsed.season.faSigningsUsed = 0;
        }
        if (!Array.isArray(parsed.season.userReleasedFaIds)) {
          parsed.season.userReleasedFaIds = [...(parsed.season.releasedToFaIds ?? [])];
        }
        if (typeof parsed.season.draftBudgetCarryover !== 'number') {
          parsed.season.draftBudgetCarryover =
            parsed.season.budgetState?.draftBudgetCarryover ?? 0;
        }
        if (parsed.season.transferMarket) {
          if (!Array.isArray(parsed.season.transferMarket.winterBargainPool)) {
            parsed.season.transferMarket.winterBargainPool = [];
          }
          if (!Array.isArray(parsed.season.transferMarket.winterLoanPool)) {
            parsed.season.transferMarket.winterLoanPool = [];
          }
          if (!Array.isArray(parsed.season.transferMarket.winterScoutTargets)) {
            parsed.season.transferMarket.winterScoutTargets = [];
          }
          if (parsed.season.transferMarket.winterMegaOffer === undefined) {
            parsed.season.transferMarket.winterMegaOffer = null;
          }
          if (typeof parsed.season.transferMarket.winterLoansSignedCount !== 'number') {
            parsed.season.transferMarket.winterLoansSignedCount = 0;
          }
          if (!Array.isArray(parsed.season.transferMarket.soldPlayerIds)) {
            parsed.season.transferMarket.soldPlayerIds = [];
          }
          if (!Array.isArray(parsed.season.transferMarket.nfsPlayerIds)) {
            parsed.season.transferMarket.nfsPlayerIds = [];
          }
          if (
            !parsed.season.transferMarket.nfsReasonByPlayerId ||
            typeof parsed.season.transferMarket.nfsReasonByPlayerId !== 'object'
          ) {
            parsed.season.transferMarket.nfsReasonByPlayerId = {};
          }
          if (!Array.isArray(parsed.season.transferMarket.failedNegotiationIds)) {
            parsed.season.transferMarket.failedNegotiationIds = [];
          }
          if (!Array.isArray(parsed.season.transferMarket.pitchedSalePlayerIds)) {
            parsed.season.transferMarket.pitchedSalePlayerIds = [];
          }
          if (!Array.isArray(parsed.season.transferMarket.quickSaleUsedPlayerIds)) {
            parsed.season.transferMarket.quickSaleUsedPlayerIds = [];
          }
        }
        if (parsed.dynasty?.offseason) {
          if (!Array.isArray(parsed.dynasty.offseason.nfsPlayerIds)) {
            parsed.dynasty.offseason.nfsPlayerIds = [];
          }
          if (
            !parsed.dynasty.offseason.nfsReasonByPlayerId ||
            typeof parsed.dynasty.offseason.nfsReasonByPlayerId !== 'object'
          ) {
            parsed.dynasty.offseason.nfsReasonByPlayerId = {};
          }
          if (!Array.isArray(parsed.dynasty.offseason.failedNegotiationIds)) {
            parsed.dynasty.offseason.failedNegotiationIds = [];
          }
          if (!Array.isArray(parsed.dynasty.offseason.pitchedSalePlayerIds)) {
            parsed.dynasty.offseason.pitchedSalePlayerIds = [];
          }
          if (!Array.isArray(parsed.dynasty.offseason.quickSaleUsedPlayerIds)) {
            parsed.dynasty.offseason.quickSaleUsedPlayerIds = [];
          }
        }
        if (parsed.season.ucl?.stage === 'special_transfer') {
          parsed.season.ucl = {
            ...parsed.season.ucl,
            stage: parsed.season.ucl.isDirectR16 ? 'r16' : 'league_phase',
          };
          if (parsed.season.transferMarket?.isUclSpecial) {
            parsed.season.transferMarket = createClosedTransferState(
              parsed.season.transferMarket.completedWindows,
              parsed.season.transferMarket.history,
              parsed.season.transferMarket.tradeHistory ?? [],
            );
          }
        }
        // Self-heal any duplicate players across Big-5 leagues, UCL rosters, FA pool, academy & loans
        if (parsed.storyMode) {
          parsed.season = deduplicateSeasonWorldRosters({
            season: parsed.season,
            userOwnedIds: seenSquadIds,
            retiredPlayerIds: parsed.dynasty?.retiredPlayerIds ?? [],
          });
          const healedStory = dedupeRosterPools(parsed);
          const migratedStory = migrateYouthAndFaOnSaveLoad(healedStory);
          parsed.starters = migratedStory.starters;
          parsed.bench = migratedStory.bench;
          parsed.usedYouthNames = migratedStory.usedYouthNames;
          if (migratedStory.season) parsed.season = migratedStory.season;
        } else {
          // Canonical cross-pool uniqueness self-heal (user > clubs > FA > academy)
          const healedWorld = dedupeRosterPools(parsed, {
            forceUclLeagueSync: true,
          });
          const migratedWorld = migrateYouthAndFaOnSaveLoad(healedWorld);
          parsed.starters = migratedWorld.starters;
          parsed.bench = migratedWorld.bench;
          parsed.usedYouthNames = migratedWorld.usedYouthNames;
          if (migratedWorld.season) parsed.season = migratedWorld.season;
          if (migratedWorld.dynasty) parsed.dynasty = migratedWorld.dynasty;
          if (parsed.dynasty) {
            const curSeasonNum = (parsed.season.seasonNumber ??
              parsed.dynasty.currentSeasonNumber ??
              1) as import('../types/dynasty').DynastySeasonNumber;
            const isOffseasonLoad = parsed.phase === 'offseason';
            const offseasonTargetSeason = isOffseasonLoad
              ? ((parsed.dynasty.offseason?.targetSeasonNumber ??
                  Math.min(3, curSeasonNum + 1)) as 2 | 3)
              : undefined;
            const combinedCur = mergePlayerStatsMaps(
              parsed.season.allPlayerStats,
              parsed.season.cupPlayerStats,
              parsed.season.uclPlayerStats,
            );
            const hasExistingLedger =
              Boolean(parsed.dynasty.dynastyPlayerLedger) &&
              Object.keys(parsed.dynasty.dynastyPlayerLedger ?? {}).length > 0;
            const syncedLedger = hasExistingLedger
              ? reconcileDynastyLedgerWithCumulativeStats({
                  ledger: parsed.dynasty.dynastyPlayerLedger!,
                  seasonSnapshots: parsed.dynasty.seasonSnapshots,
                  cumulativeUserClubStats: parsed.dynasty.cumulativeUserClubStats,
                  formerUserPlayers: parsed.dynasty.formerUserPlayers,
                  originalCoreMetaById: parsed.dynasty.originalCoreMetaById,
                  retiredPlayerIds: parsed.dynasty.retiredPlayerIds,
                  youthGraduateIds: parsed.dynasty.youthGraduateIds,
                  currentSquad: [...parsed.starters, ...parsed.bench],
                  currentSeasonNumber: offseasonTargetSeason ?? curSeasonNum,
                  isOffseason: isOffseasonLoad,
                  offseasonTargetSeason,
                  completed: false,
                })
              : backfillDynastyPlayerLedger({
                  existingLedger: parsed.dynasty.dynastyPlayerLedger,
                  seasonSnapshots: parsed.dynasty.seasonSnapshots,
                  cumulativeUserClubStats: parsed.dynasty.cumulativeUserClubStats,
                  formerUserPlayers: parsed.dynasty.formerUserPlayers,
                  originalCoreMetaById: parsed.dynasty.originalCoreMetaById,
                  retiredPlayerIds: parsed.dynasty.retiredPlayerIds,
                  youthGraduateIds: parsed.dynasty.youthGraduateIds,
                  currentSquad: [...parsed.starters, ...parsed.bench],
                  currentSeasonNumber: offseasonTargetSeason ?? curSeasonNum,
                  offseasonTargetSeason,
                  currentSeasonCombinedStats: isOffseasonLoad ? undefined : combinedCur,
                  completed: false,
                });
            if (syncedLedger !== parsed.dynasty.dynastyPlayerLedger) {
              parsed.dynasty = {
                ...parsed.dynasty,
                dynastyPlayerLedger: syncedLedger,
              };
            }
          }
        }

        // v12.60.0 team style: a legacy save has none (= the tactic's preset); bad values are dropped
        parsed.teamStyle = sanitizeTeamStyleTweaks(parsed.teamStyle);
        // Backfill v12.13.0 player-centric tactics for legacy saves (zero-breakage fallback)
        parsed.playerTactics = sanitizePlayerTactics(
          parsed.playerTactics,
          parsed.starters,
          parsed.bench,
          { includeBench: Boolean(parsed.season.liveHalftime) },
        );

        // Anti-save-scum: if user refreshed or exited mid-match (whether auto-sim stream
        // OR 2D live broadcast), immediately simulate remaining time and commit the result!
        if (parsed.season.liveHalftime) {
          const committed = settleCutOffMatch(parsed);
          persistGameStateToStorage(committed);
          return committed;
        }
      } else {
        parsed.teamStyle = sanitizeTeamStyleTweaks(parsed.teamStyle);
        parsed.playerTactics = sanitizePlayerTactics(
          parsed.playerTactics,
          parsed.starters,
          parsed.bench,
        );
      }
      if (parsed.phase === 'title' && hasSavedActiveUserProfile()) {
        return hydrateWithPersistedProfile(parsed);
      }
      return parsed;
    }
    // v12.61: an unreadable save is copied to the backup slot before a new career can overwrite it
    backupUnreadableSave(raw);
    return hydrateWithPersistedProfile(createInitialState());
  } catch {
    backupUnreadableSave(raw);
    return hydrateWithPersistedProfile(createInitialState());
  }
}

/**
 * v12.61: provider boot. After the error screen's "타이틀로", one boot opens the title screen without
 * reading (or touching) the career save; otherwise the save loads as before.
 */
export interface CareerSaveSummary {
  phase: GamePhase;
  clubName: string;
  /** the season being played; in the offseason the one being prepared */
  seasonNumber: number;
  round: number | null;
  totalRounds: number | null;
}

/** v12.61: what the title "이어하기" button shows. `null` = no career in progress. */
export function readCareerSaveSummary(): CareerSaveSummary | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(GAME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState> | null;
    if (!parsed || typeof parsed.phase !== 'string' || parsed.storyMode) return null;
    if (parsed.phase === 'title' || parsed.phase === 'story_hub' || parsed.phase === 'story_setup') {
      return null;
    }
    const season = parsed.season ?? null;
    const seasonNumber = Number(
      (parsed.phase === 'offseason' ? parsed.dynasty?.offseason?.targetSeasonNumber : null) ??
        parsed.dynasty?.currentSeasonNumber ??
        season?.seasonNumber ??
        1,
    );
    return {
      phase: parsed.phase,
      clubName: String(parsed.userClub?.name ?? ''),
      seasonNumber: Number.isFinite(seasonNumber) ? seasonNumber : 1,
      round: typeof season?.currentRound === 'number' ? season.currentRound : null,
      totalRounds: typeof season?.totalRounds === 'number' ? season.totalRounds : null,
    };
  } catch {
    return null;
  }
}

/**
 * v14.0 an earned outfit put on (or taken off) in the codex at the title screen. Every change inside a
 * career also reaches the saved profile, so the profile holds the last choice; the rest of him is the save's.
 */
export function withWornMasteryOutfit(saved: GameState): GameState {
  if (saved.storyMode || saved.phase === 'title') return saved;
  const own = normalizeManagerAvatar(saved.manager.avatar);
  const profile = loadActiveUserProfile().managerAvatar;
  if (profile.outfit === own.outfit || (profile.gender ?? 'male') !== (own.gender ?? 'male')) return saved;
  if (!masteryForOutfit(profile.outfit) && !masteryForOutfit(own.outfit)) return saved;
  return { ...saved, manager: { ...saved.manager, avatar: { ...own, outfit: profile.outfit } } };
}

function bootGameState(): GameState {
  if (consumeBootToTitleFlag()) {
    return hydrateWithPersistedProfile(createInitialState());
  }
  // v12.77 a refresh in the middle of a story run reopens that run (it lives in its own slot)
  if (readLastActiveSlot() === 'story') {
    const story = loadSavedStoryGameState();
    if (story) return story;
  }
  return withWornMasteryOutfit(loadSavedGameState());
}

export type LegacyModalTab =
  | 'hof'
  | 'global_top15'
  | 'dynasty_ranking'
  | 'achievements'
  | 'mastery';

interface GameContextValue {
  state: GameState;
  /** v12.61: the last save write failed (storage full / blocked); a small notice offers an export. */
  saveFailed: boolean;
  dismissSaveFailed: () => void;
  activeTactic: TacticId;
  chemistry: ChemistryResult;
  ratings: TeamRatings;
  legacyState: LegacyStorageState;
  legacyModalOpen: boolean;
  legacyModalInitialTab: LegacyModalTab;
  setLegacyModalOpen: (open: boolean) => void;
  openLegacyModal: (tab?: LegacyModalTab) => void;
  dreamMatchOpen: boolean;
  dreamMatchInitialOpponentId: string | null;
  dreamMatchGlobalOpponent: GlobalHofRankingEntry | null;
  openDreamMatch: (opponentId?: string | null) => void;
  openDreamMatchWithGlobalOpponent: (entry: GlobalHofRankingEntry) => void;
  closeDreamMatch: () => void;
  mixedTourneyOpen: boolean;
  /** v14.0 the draw a shared link asked for, until the tournament screen has taken it */
  mixedTourneyCode: CupCode | null;
  openMixedTourney: () => void;
  closeMixedTourney: () => void;
  consumeMixedTourneyCode: () => void;
  /** Counts a finished run once; returns the masteries it completed (they also wait as notices). */
  recordMixedTourneyRun: (run: MasteryCupRun) => MasteryId[];
  equipMastery: (action: MasteryEquipAction) => void;
  masteryUnlocks: MasteryId[];
  dismissMasteryToast: (id: MasteryId) => void;
  globalTop15Celebration: GlobalTop15CelebrationPayload | null;
  dismissGlobalTop15Celebration: () => void;
  lastGlobalSubmitResult: {
    runId: string;
    result: GlobalRankingSubmitResult;
  } | null;
  globalRankingsVersion: number;
  submitHallOfFameEntryToGlobal: (
    entry: HallOfFameEntry,
    options?: { triggerCelebration?: boolean },
  ) => Promise<GlobalRankingSubmitResult>;
  multiplayerOpen: boolean;
  soloTickerPlaying: boolean;
  setSoloTickerPlaying: (playing: boolean) => void;
  activeBlockingModal: ActiveBlockingModalKey | null;
  blockingModalFlags: BlockingModalLocalFlags;
  setBlockingModalFlags: (patch: Partial<BlockingModalLocalFlags>) => void;
  multiplayerInitialRoomCode: string | null;
  openMultiplayer: (roomCode?: string | null) => void;
  closeMultiplayer: () => void;
  recordDreamMatchOutcome: (params: {
    historicalTeamId: string;
    outcome: 'W' | 'D' | 'L';
    scoreLabel: string;
  }) => void;
  recordTitleMinigameGoal: () => {
    totalGoals: number;
    newlyUnlocked: boolean;
  };
  recentUnlocks: string[];
  dismissUnlockToast: (achievementId: string) => void;
  removeHallOfFameEntry: (entryId: string) => void;
  archiveCurrentSeasonNow: () => void;
  startNewCareer: () => void;
  proceedToManagerRoulette: () => void;
  selectClubTier: (tier: ClubTier) => void;
  runClubBusiness: (action: ClubBusinessAction) => void;
  backToClubSetup: () => void;
  goToManagerRoulette: () => void;
  applyUserProfile: (payload: {
    clubProfile: UserClubProfile;
    managerName: string;
    managerAvatar: ManagerAvatarConfig;
  }) => void;
  updateManagerProfile: (patch: {
    name?: string;
    avatar?: Partial<ManagerAvatarConfig>;
  }) => void;
  selectManagerTrait: (traitId: ManagerTraitId) => void;
  spinManagerTrait: () => void;
  confirmManagerTrait: () => void;
  updateClubProfile: (patch: Partial<UserClubProfile>) => void;
  setDraftLeaguePool: (leagues: LeagueId[]) => void;
  changeFormation: (formation: FormationId) => void;
  autoOptimizeLineup: () => void;
  optimizeHalftimeStarters: (tactic?: TacticId) => void;
  setDefaultTactic: (tactic: TacticId) => void;
  /** v12.60.0 team style (세부 전술): set one axis to a level (-2..2) */
  setTeamStyleAxis: (axis: TeamStyleAxisId, level: number, tactic?: TacticId) => void;
  /** v12.60.0 every style axis back to the default tactic's own preset */
  resetTeamStyle: () => void;
  startDraft: () => void;
  spinDraftRoulette: () => void;
  pickDraftPlayer: (player: Player) => void;
  autoCompleteDraft: () => void;
  swapSquadPositions: (
    from: { area: 'starter' | 'bench'; index: number },
    to: { area: 'starter' | 'bench'; index: number },
  ) => void;
  selectLeague: (leagueId: LeagueId) => void;
  setNextMatchTactic: (tactic: TacticId | null) => void;
  setSkipAutoVariation: (enabled: boolean) => void;
  setNextMatchGambit: (gambit: PreMatchGambitId) => void;
  startLiveMatch: () => void;
  enterHalftimeLocker: () => void;
  /** v12.55 write a live-resolved half (the 2D match's own goals / shots) into the match record. */
  applyLiveHalfOutcome: (outcome: LiveHalfOutcome) => void;
  startSecondHalfBroadcast: (params: {
    secondHalfTactic: TacticId;
    subPlayerIds?: string[];
    firstHalfStarters?: Player[];
  }) => void;
  applySecondHalfLiveSub: (params: {
    minute: number;
    subs: {
      starterIndex?: number;
      benchIndex?: number;
      outPlayerId?: string;
      inPlayerId?: string;
    }[];
    nextStarters?: (Player | null)[];
    nextBench?: (Player | null)[];
    firstHalfStarters: Player[];
    halftimeSubIds: string[];
  }) => void;
  applyLiveTouchlineDirectives: (params: {
    minute: number;
    directives: LiveTouchlineDirectives;
    firstHalfStarters?: Player[];
    halftimeSubIds?: string[];
    liveMoraleAverage?: number;
    roleChangeNote?: string;
    roleChange?: { playerId: string; roleId: import('../types/tactics').PlayerRoleId | null };
  }) => void;
  enterExtraTimeBreak: () => void;
  startExtraTimeBroadcast: (params?: {
    etTactic?: TacticId;
    extraSub?: { starterIndex: number; benchIndex: number };
    firstHalfStarters?: Player[];
    halftimeSubIds?: string[];
  }) => void;
  enterEtHalftimeLocker: () => void;
  startEtSecondHalfBroadcast: (params?: {
    etTactic?: TacticId;
    firstHalfStarters?: Player[];
    halftimeSubIds?: string[];
  }) => void;
  enterPenaltyShootout: () => void;
  commitLiveMatch: (secondHalfTactic?: TacticId) => void;
  startSoloStreamMatch: () => void;
  enterLiveBroadcastFromStream: (minute: number, inPenalties?: boolean) => void;
  cancelSoloStreamMatch: () => void;
  abortStreamAndStartLive2D: (opts?: {
    minute?: number;
    inPenalties?: boolean;
  }) => void;
  simulateSingleMatchInstant: (opts?: { deferManagerEvents?: boolean }) => void;
  simulateOneFastRound: (stopAtTransfer: boolean, stopAtCup?: boolean) => void;
  simulateToNextTransfer: () => void;
  skipToSeasonEnd: () => void;
  transferSpinClubs: () => void;
  transferSubmitOffer: (
    target: TransferTargetPlayer,
    outSlot: { area: 'starter' | 'bench'; index: number },
    cashOfferM?: number,
  ) => void;
  tradeSubmitPackage: (payload: {
    partnerClub: Club;
    partnerLeagueId: LeagueId;
    partnerClubRank: number;
    partnerLeagueSize: number;
    userSentSlots: { area: 'starter' | 'bench'; index: number }[];
    aiTargetPlayers: Player[];
    aiFillerPlayers?: Player[];
    cashOfferM?: number;
  }) => void;
  tradeAcceptIncoming: (offerId: string) => void;
  tradeRejectIncoming: (offerId: string) => void;
  transferCloseWindow: () => void;
  hireStaffCoach: (coachId: StaffCoachId) => void;
  skipStaffCoach: () => void;
  dismissFfpOpeningNotice: () => void;
  dismissKickoffBriefing: () => void;
  dismissMidSeasonReview: () => void;
  dismissMonthlyAwardModal: () => void;
  dismissAdaptationAlert: () => void;
  dismissAwakeningAlert: () => void;
  dismissPremonitionAlert: () => void;
  toggleFocusedDevelopmentPlayer: (playerId: string) => void;
  markCupCelebrated: () => void;
  dismissLeagueFinaleBanner: () => void;
  dismissUclLpStandingsNotice: () => void;
  dismissUclMilestone: (keepChampion?: boolean) => void;
  enterUclMode: () => void;
  simulateUclLeaguePhaseToEnd: () => void;
  simulateUclPlayoffBye: () => void;
  simulateUclToEnd: () => void;
  skipUclToFinalSummary: () => void;
  finishUclToSummary: () => void;
  resolveManagerEvent: (choiceId: string) => void;
  dismissManagerEventResolution: () => void;
  answerInboxMessage: (itemId: string, choiceId: string) => void;
  markPhoneRead: (ids: string[]) => void;
  dismissInjuryAlerts: (autoReturnsToAdd?: InjuryAutoReturnEntry[]) => void;
  autoReplaceInjuredStarter: (
    starterSlotIndex: number,
    benchIndex: number,
    playerId: string,
  ) => void;
  dismissInjuryReturnToast: (id?: string) => void;
  dismissRolePlaystyleToast: (id?: string) => void;
  resetGame: () => void;
  /** v12.61: back to the title screen; every save is kept. */
  returnToTitle: () => void;
  /** v12.61: loads the career save from the title. Returns false when there is none. */
  resumeCareerSave: () => boolean;
  // Story Mode state & actions (fully isolated from normal career & global ranking)
  storyCodex: StoryCodexStorage;
  storyChecklist: StoryChecklistSummary | null;
  storyLastNewBest: boolean;
  activeStorySaveAvailable: boolean;
  openStoryHub: () => void;
  enterStorySetup: (bundle: StoryScenarioDataBundle) => void;
  setStoryManagerTrait: (traitId: ManagerTraitId) => void;
  startStorySeason: () => void;
  resumeStorySave: () => boolean;
  exitStoryToTitle: () => void;
  abandonStorySave: () => void;
  // v11.0.0 Dynasty, Offseason Wizard, Hijacking, News & Global Dynasty Ranking
  enterDynastyOffseason: () => void;
  offseasonSetStep: (step: OffseasonStep) => void;
  offseasonDecideClassic: (playerId: string, decision: 'renewed' | 'released') => void;
  offseasonDecideExpiringContract: (
    playerId: string,
    decision: 'renewed' | 'released',
  ) => void;
  offseasonDecideBigClubBid: (bidId: string, decision: 'accepted' | 'rejected') => void;
  offseasonMarkPlayerListed: (playerId: string) => void;
  offseasonSellListedPlayer: (payload: {
    playerId: string;
    buyingClub: Club;
    buyingLeagueId: LeagueId;
    offerCashM: number;
  }) => void;
  offseasonSelectStaffCoach: (coachId: StaffCoachId | null) => void;
  offseasonDecideYouth: (candidatePlayerId: string | null, releasePlayerId?: string) => void;
  offseasonSpinSummerClubs: (preferredPosition?: Position) => void;
  offseasonSignBosman: (bosmanTargetId: string, releasePlayerId?: string) => void;
  offseasonTriggerBuyout: (buyoutTargetId: string, releasePlayerId?: string) => void;
  offseasonAttemptCashSigning: (targetPlayerId: string, extraCashOfferM?: number) => void;
  offseasonAttemptSummerTrade: (payload: {
    clubReelIndex: number;
    userSentPlayerIds: string[];
    aiTargetPlayerIds: string[];
    aiFillerPlayerIds?: string[];
    cashOfferM?: number;
  }) => void;
  offseasonResolveHijack: (matchBid: boolean) => void;
  offseasonEmergencyFill: () => void;
  startNextDynastySeason: () => void;
  transferResolveHijack: (matchBid: boolean) => void;
  cashBuyPlayer: (payload: {
    targetPlayer: Player;
    sellingClub: Club;
    sellingLeagueId: LeagueId;
    feeM: number;
    bargainId?: string;
    isBargainDeal?: boolean;
    initialMoralePenalty?: -1 | -2;
    skipHijackCheck?: boolean;
    acceptedFromCounterOffer?: boolean;
    rollHijack?: boolean;
  }) => void;
  cashLoanPlayer: (payload: {
    loanId?: string;
    targetPlayer: Player;
    originClub: Club;
    originLeagueId: LeagueId;
    loanFeeM: number;
  }) => void;
  cashSellPlayer: (payload: {
    playerId: string;
    buyingClub: Club;
    buyingLeagueId: LeagueId;
    cashM: number;
    isQuickSale?: boolean;
  }) => void;
  recordFailedNegotiation: (playerId: string, message?: string) => void;
  recordPitchedSale: (playerId: string) => void;
  cashDecideMegaOffer: (decision: 'accepted' | 'rejected') => void;
  cashReleasePlayer: (playerId: string) => void;
  cashSignFreeAgent: (payload: {
    playerId?: string;
    feeM?: number;
    emergencyFree?: boolean;
  }) => void;
  cashResolveHijack: (decision: 'match' | 'fold') => void;
  callUpAcademyYouth: (youthPlayerId: string, releasePlayerId?: string) => void;
  signAlwaysFaPlayer: (faPlayerId: string, releasePlayerId?: string) => void;
  markNewsRead: () => void;
  removeDynastyArchiveEntry: (dynastyRunId: string) => void;
  submitDynastyEntryToGlobal: (
    entry: DynastyHallOfFameEntry,
  ) => Promise<GlobalDynastySubmitResult>;
  lastDynastySubmitResult: {
    dynastyRunId: string;
    result: GlobalDynastySubmitResult;
  } | null;
  // v12.13.0 Player-Centric Tactics Phase 1
  setPlayerTactics: (config: PlayerTacticsConfig) => void;
  setPlayerIndividualRole: (playerId: string, roleId: PlayerRoleId | null) => void;
  setFocalPoint: (focalPoint: { playerId: string; mode: FocalPointMode } | null) => void;
  setSetPieceTaker: (
    kind: 'penalty' | 'directFk' | 'cornerFk',
    playerId: string | null,
  ) => void;
  setSubstitutionPolicy: (patch: Partial<SubstitutionPolicy>) => void;
  resetPlayerTactics: () => void;
  // v12.16.0 Clubhouse & Training Campus RPG Phase 1 & Phase 2 Drills
  encourageClubhousePlayer: (playerId: string) => void;
  completeClubhouseDrill: (payload: ClubhouseDrillCompletionPayload) => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(
    gameReducer,
    undefined,
    bootGameState,
  );
  const [legacyState, setLegacyState] = useState<LegacyStorageState>(() =>
    loadLegacyState(),
  );
  const [storyCodex, setStoryCodex] = useState<StoryCodexStorage>(() =>
    loadStoryCodex(),
  );
  const [storyLastNewBest, setStoryLastNewBest] = useState(false);
  const [activeStorySaveAvailable, setActiveStorySaveAvailable] = useState<boolean>(() =>
    hasActiveStorySave(),
  );
  const activeStoryBundleRef = useRef<StoryScenarioDataBundle | null>(null);
  const [legacyModalOpen, setLegacyModalOpen] = useState(false);
  const [legacyModalInitialTab, setLegacyModalInitialTab] =
    useState<LegacyModalTab>('hof');
  const [dreamMatchOpen, setDreamMatchOpen] = useState(false);
  const [dreamMatchInitialOpponentId, setDreamMatchInitialOpponentId] =
    useState<string | null>(null);
  const [dreamMatchGlobalOpponent, setDreamMatchGlobalOpponent] =
    useState<GlobalHofRankingEntry | null>(null);
  const [mixedTourneyCode, setMixedTourneyCode] = useState<CupCode | null>(() =>
    typeof window === 'undefined' ? null : readCupCodeFromSearch(window.location.search),
  );
  const [mixedTourneyOpen, setMixedTourneyOpen] = useState<boolean>(() => mixedTourneyCode !== null);
  const [masteryUnlocks, setMasteryUnlocks] = useState<MasteryId[]>([]);
  const [globalTop15Celebration, setGlobalTop15Celebration] =
    useState<GlobalTop15CelebrationPayload | null>(null);
  const [lastGlobalSubmitResult, setLastGlobalSubmitResult] = useState<{
    runId: string;
    result: GlobalRankingSubmitResult;
  } | null>(null);
  const [lastDynastySubmitResult, setLastDynastySubmitResult] = useState<{
    dynastyRunId: string;
    result: GlobalDynastySubmitResult;
  } | null>(null);
  const [globalRankingsVersion, setGlobalRankingsVersion] = useState(0);
  const inFlightGlobalSubmitRef = useRef<Set<string>>(new Set());
  const [multiplayerInitialRoomCode, setMultiplayerInitialRoomCode] =
    useState<string | null>(() => extractRoomCodeFromUrl());
  const [multiplayerOpen, setMultiplayerOpen] = useState<boolean>(() =>
    Boolean(extractRoomCodeFromUrl()),
  );
  const [soloTickerPlaying, setSoloTickerPlaying] = useState(false);
  const modalScopeKey = `${state.phase}:${state.dynasty?.dynastyRunId ?? 'solo'}:${state.season?.seasonNumber ?? 0}:${state.season?.leagueId ?? 'none'}`;
  const [scopedModalFlags, setScopedModalFlags] = useState<{
    scopeKey: string;
    flags: BlockingModalLocalFlags;
  }>(() => ({ scopeKey: modalScopeKey, flags: {} }));

  // v15.7 a match cut off by a reload was settled while the save was read: its result stays open until it is closed
  const [cutOffResult, setCutOffResult] = useState(readCutOffResult);
  const cutOffResultOpen =
    cutOffResult !== null &&
    cutOffResult.slot === (state.storyMode ? 'story' : 'career') &&
    state.season?.lastUserMatch?.fixtureId === cutOffResult.fixtureId;
  const cutOffHadMore = cutOffResult?.hadMore === true;

  const setBlockingModalFlags = useCallback(
    (patch: Partial<BlockingModalLocalFlags>) => {
      if (patch.leagueQuickSkipOpen !== undefined || patch.uclSkipResultOpen !== undefined) {
        dropCutOffResult();
        setCutOffResult(null);
      }
      setScopedModalFlags((prev) => {
        const base = prev.scopeKey === modalScopeKey ? prev.flags : {};
        let changed = prev.scopeKey !== modalScopeKey;
        for (const k of Object.keys(patch) as (keyof BlockingModalLocalFlags)[]) {
          if (base[k] !== patch[k]) {
            changed = true;
            break;
          }
        }
        return changed
          ? { scopeKey: modalScopeKey, flags: { ...base, ...patch } }
          : prev;
      });
    },
    [modalScopeKey],
  );

  const resetBlockingModalFlags = useCallback(() => {
    setScopedModalFlags({ scopeKey: '', flags: {} });
  }, []);

  const blockingModalFlags = useMemo<BlockingModalLocalFlags>(() => {
    const flags = scopedModalFlags.scopeKey === modalScopeKey ? scopedModalFlags.flags : {};
    return cutOffResultOpen ? { ...flags, leagueQuickSkipOpen: true, uclSkipResultOpen: true, resultInterrupted: cutOffHadMore } : flags;
  }, [scopedModalFlags, modalScopeKey, cutOffResultOpen, cutOffHadMore]);

  const activeBlockingModal = useMemo<ActiveBlockingModalKey | null>(
    () =>
      resolveActiveBlockingModal(state, {
        ...blockingModalFlags,
        dreamMatchOpen,
        mixedTourneyOpen,
        multiplayerOpen,
        soloTickerPlaying,
        globalTop15CelebrationOpen: Boolean(globalTop15Celebration),
      }),
    [
      state,
      blockingModalFlags,
      dreamMatchOpen,
      mixedTourneyOpen,
      multiplayerOpen,
      soloTickerPlaying,
      globalTop15Celebration,
    ],
  );

  const [recentUnlocks, setRecentUnlocks] = useState<string[]>([]);

  const latestStateRef = useRef<GameState>(state);
  const persistTimerRef = useRef<number | null>(null);
  // v12.76 whether the pending write waits on an idle callback (else a 0 ms timer)
  const persistIdleRef = useRef(false);
  const persistedStateRef = useRef<GameState | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  // v14.0 a codex the device refused to store: the next change starts from it, not from the older record
  const unsavedMasteryRef = useRef<MasteryStorageState | null>(null);
  const careerUnsavedRef = useRef(false);

  /** Writes the latest state now (coalesced: unchanged state is never written twice). */
  const flushPersist = useCallback(() => {
    if (isSaveWriteHeld()) return;
    if (persistTimerRef.current !== null) {
      if (persistIdleRef.current && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(persistTimerRef.current);
      } else {
        window.clearTimeout(persistTimerRef.current);
      }
      persistTimerRef.current = null;
    }
    const latest = latestStateRef.current;
    if (persistedStateRef.current === latest) return;
    persistedStateRef.current = latest;
    const ok = persistGameStateToStorage(latest);
    careerUnsavedRef.current = !ok;
    // a career that is stored does not take back the notice of a codex that is not
    const codexUnsaved = unsavedMasteryRef.current !== null;
    setSaveFailed((prev) => !ok || (prev && codexUnsaved));
  }, []);

  // v12.61: the save is written right after paint (one timer per burst of dispatches) instead of
  // blocking every commit; tab close / refresh / backgrounding still flush it synchronously below,
  // so a quick refresh after a roulette spin, transfer or match still never rolls back.
  useLayoutEffect(() => {
    // A switch between save slots (career ↔ story ↔ title) writes the pending state first, so the
    // last move of the slot being left is never lost to the deferred write.
    const prev = latestStateRef.current;
    if (
      persistTimerRef.current !== null &&
      prev !== state &&
      resolvePersistSlot(prev) !== resolvePersistSlot(state)
    ) {
      flushPersist();
    }
    latestStateRef.current = state;
    if (state.storyMode && state.season) {
      setActiveStorySaveAvailable(true);
    }
    if (typeof window === 'undefined') return;
    if (persistTimerRef.current === null) {
      const write = () => {
        persistTimerRef.current = null;
        flushPersist();
      };
      // v12.76 the write waits for an idle moment (at most PERSIST_IDLE_TIMEOUT_MS), so a tap right after
      // a dispatch is never held up by the serialise + setItem; the pagehide / hidden flush still runs
      persistIdleRef.current = typeof window.requestIdleCallback === 'function';
      persistTimerRef.current = persistIdleRef.current
        ? window.requestIdleCallback(write, { timeout: PERSIST_IDLE_TIMEOUT_MS })
        : window.setTimeout(write, 0);
    }
  }, [state, flushPersist]);

  // Safety flush on tab close / mobile browser refresh / backgrounding
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushNow = () => {
      flushPersist();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPersist();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
      flushPersist();
    };
  }, [flushPersist]);

  // v12.59.0 during a live broadcast the team plays the tactic of the half in play (chosen at half-time)
  const activeTactic: TacticId =
    resolveLiveBroadcastUserTactic(state.season?.liveHalftime) ??
    state.season?.nextMatchTactic ??
    state.season?.defaultTactic ??
    state.defaultTactic;
  // v12.91.0 in the summer the coach just picked is already at work, last season's has left
  const activeStaffCoachId =
    (state.phase === 'offseason' ? state.dynasty?.offseason?.selectedStaffCoachId : null) ??
    state.season?.staffCoach?.hiredCoachId ??
    null;
  const activeFfpChemPenalty = state.season?.budgetState?.chemPenalty ?? 0;
  const activeAdaptationMatches = state.season?.playerAdaptationMatches;

  const chemistry = useMemo(
    () =>
      calculateChemistry(
        state.formation,
        state.starters,
        activeTactic,
        state.manager.traitId,
        undefined,
        {
          userClubName: state.userClub.name,
          staffCoachId: activeStaffCoachId,
          ffpChemPenalty: activeFfpChemPenalty,
          adaptationMatches: activeAdaptationMatches,
        },
      ),
    [
      state.formation,
      state.starters,
      activeTactic,
      state.manager.traitId,
      activeStaffCoachId,
      activeFfpChemPenalty,
      activeAdaptationMatches,
      state.userClub.name,
    ],
  );

  const ratings = useMemo(
    () =>
      calculateTeamRatings(
        state.formation,
        state.starters,
        chemistry.total,
        state.manager.traitId,
        chemistry.slotSynergies,
        activeTactic,
        activeStaffCoachId,
      ),
    [
      state.formation,
      state.starters,
      chemistry.total,
      chemistry.slotSynergies,
      state.manager.traitId,
      activeTactic,
      activeStaffCoachId,
    ],
  );

  // Real-time 24 Hidden Achievements evaluation + instant unlock toast notifications
  // Hard isolation: Story Mode runs NEVER unlock regular Legacy Achievements!
  useEffect(() => {
    if (state.storyMode || !state.season) return;
    const earnedIds = evaluateAchievements({
      leagueId: state.season.leagueId,
      totalRounds: state.season.totalRounds,
      standings: state.season.standings,
      userLeagueMatchHistory: state.season.userMatchHistory,
      allPlayerStats: state.season.allPlayerStats,
      cup: state.season.cup,
      userCupMatchHistory: state.season.userCupMatchHistory,
      ucl: state.season.ucl,
      userUclMatchHistory: state.season.userUclMatchHistory,
      starters: state.starters,
      bench: state.bench,
      teamAvgOvr: ratings.rawOvr,
      chemistry: chemistry.total,
      trackers: state.season.achievementTrackers ?? createInitialTrackers(),
    });
    if (earnedIds.length === 0) return;

    const league = getLeagueById(state.season.leagueId);
    const clubName = state.userClub.name;
    const starterOvr = starterAverageOvr(state.starters).toFixed(1);
    const timer = window.setTimeout(() => {
      const { legacyState: updatedLegacy, newlyUnlockedIds } =
        unlockAchievementsInStorage({
          achievementIds: earnedIds,
          clubName,
          leagueName: league.koreanName,
          summaryNote: `${league.koreanName} · 선발 OVR ${starterOvr}`,
        });
      if (newlyUnlockedIds.length > 0) {
        setLegacyState(updatedLegacy);
        setRecentUnlocks((prev) =>
          Array.from(new Set([...prev, ...newlyUnlockedIds])),
        );
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    state.storyMode,
    state.season,
    state.starters,
    state.bench,
    state.userClub.name,
    ratings.rawOvr,
    chemistry.total,
  ]);

  const submitHallOfFameEntryToGlobal = useCallback(
    async (
      entry: HallOfFameEntry,
      options?: { triggerCelebration?: boolean },
    ): Promise<GlobalRankingSubmitResult> => {
      const effectiveRunId = (entry.runId ?? entry.id).trim();
      if (inFlightGlobalSubmitRef.current.has(effectiveRunId)) {
        return {
          ok: false,
          entered: false,
          rank: null,
          alreadyExists: true,
          cutoffScore: null,
          totalCount: 0,
          prunedCount: 0,
          error: '이미 올리는 중입니다.',
        };
      }
      inFlightGlobalSubmitRef.current.add(effectiveRunId);
      try {
        const res = await submitGlobalHofRanking(entry);
        setLastGlobalSubmitResult({ runId: effectiveRunId, result: res });
        if (res.ok && res.entered && res.rank !== null) {
          setGlobalRankingsVersion((v) => v + 1);
          if (
            options?.triggerCelebration &&
            !res.alreadyExists &&
            !hasCelebratedGlobalTop15(effectiveRunId)
          ) {
            markGlobalTop15Celebrated(effectiveRunId);
            setGlobalTop15Celebration({
              runId: effectiveRunId,
              rank: res.rank,
              totalScore: Math.round(entry.seasonScore.totalScore),
              grade: entry.seasonScore.grade,
              clubName: entry.userClub.name,
              managerName: entry.managerName ?? DEFAULT_MANAGER_NAME,
              trophies: entry.trophies,
              isTreble: entry.isTreble,
              uclWon: entry.uclWon,
              isLeagueChampion: entry.isLeagueChampion,
              cupWon: entry.cupWon,
              prunedCount: res.prunedCount,
            });
          }
        }
        return res;
      } finally {
        inFlightGlobalSubmitRef.current.delete(effectiveRunId);
      }
    },
    [],
  );

  const archiveCurrentSeasonNow = useCallback(() => {
    // Hard isolation: Story Mode & Dynasty Seasons 2..3 NEVER archive to single-season HOF or global_hof_rankings
    const seasonNum = state.season?.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1;
    if (
      state.storyMode ||
      !state.season ||
      state.season.legacyArchived ||
      seasonNum > 1
    ) {
      return;
    }
    const score =
      state.season.seasonScore ?? computeSeasonScoreFromState(state);
    if (!score) return;

    const combinedStats = mergePlayerStatsMaps(
      state.season.allPlayerStats,
      state.season.cupPlayerStats,
      state.season.uclPlayerStats,
    );
    const earnedIds = evaluateAchievements({
      leagueId: state.season.leagueId,
      totalRounds: state.season.totalRounds,
      standings: state.season.standings,
      userLeagueMatchHistory: state.season.userMatchHistory,
      allPlayerStats: state.season.allPlayerStats,
      cup: state.season.cup,
      userCupMatchHistory: state.season.userCupMatchHistory,
      ucl: state.season.ucl,
      userUclMatchHistory: state.season.userUclMatchHistory,
      starters: state.starters,
      bench: state.bench,
      teamAvgOvr: ratings.rawOvr,
      chemistry: chemistry.total,
      trackers: state.season.achievementTrackers ?? createInitialTrackers(),
    });

    const clubNameById: Record<string, string> = {};
    for (const c of state.season.clubs) clubNameById[c.id] = c.name;
    if (state.season.ucl) {
      for (const c of state.season.ucl.clubs) clubNameById[c.id] = c.name;
    }
    const matchHistory = buildCompactMatchHistory({
      leagueMatches: state.season.userMatchHistory,
      cupMatches: state.season.userCupMatchHistory,
      uclMatches: state.season.userUclMatchHistory,
      clubNameById,
    });

    const filledStarters = state.starters.filter((p): p is Player => p !== null);
    const slotSynValues = Object.values(chemistry.slotSynergies);
    const avgSynergyOvrBonus =
      slotSynValues.length > 0
        ? Math.round(
            (slotSynValues.reduce((sum, s) => sum + s.totalBonus, 0) /
              slotSynValues.length) *
              100,
          ) / 100
        : 0;
    const managerSynergyCount = filledStarters.filter(
      (p) => evaluateManagerPlayerSynergy(p, state.manager.traitId).isMatch,
    ).length;
    const userRow = state.season.standings.find((r) => r.teamId === USER_CLUB_ID);
    const played = Math.max(1, userRow?.played ?? state.season.totalRounds);
    const managerRating = computeUserSeasonManagerRating({
      finalLeagueRank: getUserRank(state.season.standings, USER_CLUB_ID),
      wonCup: didUserWinCup(state.season.cup, USER_CLUB_ID),
      wonUcl: didUserWinUcl(state.season.ucl, USER_CLUB_ID),
      leagueLosses: userRow?.lost ?? 0,
      leaguePlayed: played,
      converted38Points: ((userRow?.points ?? 0) / played) * 38,
      chemistry: chemistry.total,
      managerSynergyCount,
    });

    const effectiveRunId = state.season.runId || generateSeasonRunId();
    const effectiveTotalOvr =
      Math.round(
        ((ratings.effectiveAtt + ratings.effectiveMid + ratings.effectiveDef) /
          3) *
          10,
      ) / 10;
    const staffCoachId = state.season.staffCoach?.hiredCoachId ?? null;
    const teamStory = generateSoloSeasonTeamStory({
      userClubName: state.userClub.name,
      managerName: state.manager.name,
      managerTraitId: state.manager.traitId,
      managerRating,
      staffCoachId,
      formation: state.formation,
      tactic: state.season.defaultTactic,
      leagueName: getLeagueById(state.season.leagueId).koreanName,
      clubs: state.season.clubs,
      standings: state.season.standings,
      fixtures: state.season.fixtures,
      totalRounds: state.season.totalRounds,
      userMatchHistory: state.season.userMatchHistory,
      userCupMatchHistory: state.season.userCupMatchHistory,
      userUclMatchHistory: state.season.userUclMatchHistory,
      cup: state.season.cup,
      ucl: state.season.ucl,
      starters: state.starters,
      bench: state.bench,
      combinedStatsMap: combinedStats,
      baseAvgOvr: starterAverageOvr(state.starters),
      effectiveOvr: effectiveTotalOvr,
      chemistry: chemistry.total,
      ffpTier: state.season.budgetState?.ffpTier,
      tacticalAdaptation: state.season.tacticalAdaptation ?? null,
      tradeHistory: state.season.transferMarket?.tradeHistory ?? [],
      storyCrisisLog: state.season.storyCrisisLog ?? null,
      managerSynergyCount,
      // Story mode is a single campaign: no "첫 시즌", "세 시즌", "다음 시즌"
      seasonNumber: state.storyMode
        ? undefined
        : ((state.season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1) as 1 | 2 | 3),
      isTitleDefense: !state.storyMode && Boolean(state.season.defendingChampionLeague),
      openingExpectedRank: resolveOpeningExpectedRank(state.season.titleOddsHistory),
      coachHiredRound: state.season.staffCoach?.hiredRound,
    });

    const updated = archiveSeasonToHallOfFame({
      runId: effectiveRunId,
      draftLeaguePool: state.draftLeaguePool,
      clubTier: state.clubTier,
      userClub: state.userClub,
      managerName: state.manager.name,
      managerAvatar: state.manager.avatar,
      managerTraitId: state.manager.traitId,
      managerRating,
      staffCoachId,
      leagueId: state.season.leagueId,
      formation: state.formation,
      defaultTactic: state.season.defaultTactic,
      standings: state.season.standings,
      totalRounds: state.season.totalRounds,
      cup: state.season.cup,
      ucl: state.season.ucl,
      teamAvgOvr: starterAverageOvr(state.starters),
      chemistry: chemistry.total,
      avgSynergyOvrBonus,
      managerSynergyCount,
      seasonScore: score,
      awards: state.season.awards,
      globalAwards: state.season.globalAwards ?? null,
      matchHistory,
      teamStory,
      starters: state.starters,
      bench: state.bench,
      combinedPlayerStats: combinedStats,
      unlockedAchievementIds: earnedIds,
    });
    setLegacyState(updated);
    dispatch({ type: 'MARK_LEGACY_ARCHIVED' });

    const archivedEntry =
      updated.hallOfFame.find((e) => (e.runId ?? e.id) === effectiveRunId) ??
      updated.hallOfFame[0];
    if (
      archivedEntry &&
      isFullFiveLeagueDraftPool(state.draftLeaguePool) &&
      isTierRankingEligible(archivedEntry.clubTier)
    ) {
      void submitHallOfFameEntryToGlobal(archivedEntry, {
        triggerCelebration: true,
      });
    }
  }, [state, ratings, chemistry, submitHallOfFameEntryToGlobal]);

  // Auto-archive completed Season 1 runs into Hall of Fame ONLY when reaching historical-team caliber
  // (score >= 6,500, S+ grade, UCL title, or Treble). Dynasty Seasons 2..3 are strictly isolated.
  useEffect(() => {
    const seasonNum = state.season?.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1;
    if (
      state.storyMode ||
      state.phase !== 'season_end' ||
      !state.season ||
      state.season.legacyArchived ||
      seasonNum > 1
    ) {
      return;
    }
    const uclDone = Boolean(state.season.ucl?.completed);
    if (!uclDone) return;

    const score =
      state.season.seasonScore ?? computeSeasonScoreFromState(state);
    if (!score) return;

    const wonLeague =
      getUserRank(state.season.standings, USER_CLUB_ID) === 1;
    const wonCup = didUserWinCup(state.season.cup, USER_CLUB_ID);
    const wonUcl = didUserWinUcl(state.season.ucl, USER_CLUB_ID);
    const isTreble = wonLeague && wonCup && wonUcl;

    if (
      isEligibleForAutoHofInduction({
        seasonScore: score,
        wonUcl,
        isTreble,
      })
    ) {
      const timer = window.setTimeout(() => {
        archiveCurrentSeasonNow();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [state, archiveCurrentSeasonNow]);

  // v15.4 careers already sent this visit (a record the device keeps refusing is not sent again and again)
  const submittedDynastyRunsRef = useRef<Set<string>>(new Set());
  const submitDynastyEntryToGlobal = useCallback(
    async (entry: DynastyHallOfFameEntry): Promise<GlobalDynastySubmitResult> => {
      const key = `dyn:${entry.dynastyRunId}`;
      if (inFlightGlobalSubmitRef.current.has(key)) {
        return {
          ok: true,
          entered: false,
          rank: null,
          alreadyExists: true,
          cutoffScore: null,
          totalCount: 0,
          prunedCount: 0,
        };
      }
      inFlightGlobalSubmitRef.current.add(key);
      try {
        const res = await submitGlobalDynastyRanking(entry);
        setLastDynastySubmitResult({ dynastyRunId: entry.dynastyRunId, result: res });
        if (res.ok) {
          setGlobalRankingsVersion((v) => v + 1);
        }
        return res;
      } finally {
        inFlightGlobalSubmitRef.current.delete(key);
      }
    },
    [],
  );

  const removeDynastyArchiveEntry = useCallback((dynastyRunId: string) => {
    const updated = deleteDynastyArchiveEntry(dynastyRunId);
    setLegacyState(updated);
  }, []);

  // Record every completed solo season (S1, S2, S3) into permanent Manager Career Profile (deduplicated)
  useEffect(() => {
    if (state.storyMode || state.phase !== 'season_end' || !state.season) return;
    const uclDone = Boolean(state.season.ucl?.completed);
    if (!uclDone) return;
    const s = state.season;
    const row = s.standings.find((r) => r.teamId === USER_CLUB_ID);
    const score = s.seasonScore ?? computeSeasonScoreFromState(state);
    if (!score) return;
    const rank = getUserRank(s.standings, USER_CLUB_ID);
    const wonLeague = rank === 1;
    const wonCup = didUserWinCup(s.cup, USER_CLUB_ID);
    const wonUcl = didUserWinUcl(s.ucl, USER_CLUB_ID);
    const runKey = s.runId ?? `s-${s.leagueId}-${s.seasonNumber ?? 1}-${score.totalScore}`;

    const timer = window.setTimeout(() => {
      const updated = recordSeasonInCareerProfile({
        runKey,
        leagueId: s.leagueId,
        won: row?.won ?? 0,
        drawn: row?.drawn ?? 0,
        lost: row?.lost ?? 0,
        isLeagueChampion: wonLeague,
        cupWon: wonCup,
        uclWon: wonUcl,
        isTreble: wonLeague && wonCup && wonUcl,
        awakenedCountThisSeason: Object.keys(
          filterAwakenedMapToSeason(s.awakenedPlayers, s.seasonNumber ?? 1),
        ).length,
        seasonScore: score.totalScore,
      });
      setLegacyState(updated);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state]);

  // Auto-archive completed 3-Season Dynasty runs & submit to Weekly Global Dynasty Rankings (isolated from single-season HOF)
  useEffect(() => {
    if (
      state.storyMode ||
      state.phase !== 'season_end' ||
      !state.season ||
      !state.dynasty ||
      state.dynasty.dynastyArchived
    ) {
      return;
    }
    const seasonNum = state.season.seasonNumber ?? state.dynasty.currentSeasonNumber;
    if (seasonNum !== 3 || !state.season.ucl?.completed) return;

    const entry = buildDynastyHallOfFameEntryFromState({
      state,
      chemistry,
    });
    if (!entry) return;

    const timer = window.setTimeout(() => {
      const updated = archiveDynastyRun(entry);
      setLegacyState(updated);
      // v15.4 refused by the device: the career stays unarchived, so the next visit writes the record again
      if (wasLastLegacyWriteSaved()) dispatch({ type: 'MARK_DYNASTY_ARCHIVED' });
      else setSaveFailed(true);
      if (
        entry.fullFiveLeaguePool &&
        isTierRankingEligible(entry.clubTier) &&
        !submittedDynastyRunsRef.current.has(entry.dynastyRunId)
      ) {
        submittedDynastyRunsRef.current.add(entry.dynastyRunId);
        void submitDynastyEntryToGlobal(entry);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state, chemistry, submitDynastyEntryToGlobal]);

  // Auto-generate compact round news & fan community reactions whenever a new league/Cup/UCL step finishes
  const newsSeasonNum = state.season?.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1;
  const newsIsUcl =
    (state.phase === 'ucl' || (state.phase === 'season_end' && Boolean(state.season?.ucl?.completed))) &&
    Boolean(state.season?.ucl) &&
    state.season?.ucl?.userParticipated !== false;
  const newsRound = newsIsUcl
    ? computeUclNewsStep(state.season?.ucl)
    : (state.season?.currentRound ?? 0);
  const newsCupSignature = state.season?.cup
    ? `${state.season.cup.pendingStage ?? 'none'}-${state.season.cup.rounds.r16.every((m) => m.played) ? 1 : 0}${state.season.cup.rounds.qf.every((m) => m.played) ? 1 : 0}${state.season.cup.rounds.sf.every((m) => m.played) ? 1 : 0}${state.season.cup.rounds.final.every((m) => m.played) ? 1 : 0}`
    : '';
  const newsLastKey = state.season?.newsFeed?.lastGeneratedKey ?? '';
  useEffect(() => {
    if (state.storyMode || !state.season || newsRound <= 0) return;
    // v11.3.0/v11.4.2: also cover final league round and completed UCL final on season_end screen
    const isLeagueFinalRoundEnd =
      state.phase === 'season_end' &&
      !newsIsUcl &&
      newsRound >= state.season.totalRounds;
    const isUclFinalEnd =
      state.phase === 'season_end' && newsIsUcl;
    if (
      state.phase !== 'season' &&
      state.phase !== 'ucl' &&
      !isLeagueFinalRoundEnd &&
      !isUclFinalEnd
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      dispatch({ type: 'REFRESH_ROUND_NEWS' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    state.storyMode,
    state.season,
    state.phase,
    newsSeasonNum,
    newsIsUcl,
    newsRound,
    newsCupSignature,
    newsLastKey,
  ]);

  const storyChecklist = useMemo<StoryChecklistSummary | null>(() => {
    if (!state.storyMode || !state.season) return null;
    return evaluateStoryChecklist({
      storyMode: state.storyMode,
      season: state.season,
      starters: state.starters,
      bench: state.bench,
    });
  }, [state.storyMode, state.season, state.starters, state.bench]);

  // Scenarios share one memory of manager events, also when a run is left half way
  const storyEventIds = state.storyMode ? state.season?.managerEvents?.usedEventIds : undefined;
  useEffect(() => {
    if (storyEventIds && storyEventIds.length > 0) rememberStoryEventIds(storyEventIds);
  }, [storyEventIds]);

  // Report anonymous Story Mode start count once per unique runId (completely isolated from global_hof_rankings)
  const storyStartScenarioId = state.storyMode?.scenarioId ?? null;
  const storyStartRunId = state.season?.runId ?? null;
  useEffect(() => {
    if (!storyStartScenarioId || !storyStartRunId || state.phase !== 'season') {
      return;
    }
    void reportStoryModeEvent({
      scenarioId: storyStartScenarioId,
      eventType: 'start',
      runId: storyStartRunId,
    });
  }, [state.phase, storyStartScenarioId, storyStartRunId]);

  // Automatically record Story Mode completion & stars into isolated Story Codex (NEVER global rankings)
  useEffect(() => {
    if (
      !state.storyMode ||
      !state.season ||
      state.phase !== 'season_end' ||
      state.storyMode.codexRecorded ||
      !storyChecklist
    ) {
      return;
    }
    const uclFinalized = !state.storyMode.hasUcl || Boolean(state.season.ucl?.completed);
    if (!uclFinalized) return;

    const rank = getUserRank(state.season.standings, USER_CLUB_ID);
    const userRow = state.season.standings.find((r) => r.teamId === USER_CLUB_ID);
    const wonCup = didUserWinCup(state.season.cup, USER_CLUB_ID);
    const wonUcl = didUserWinUcl(state.season.ucl, USER_CLUB_ID);
    const meta = getStoryScenarioMeta(state.storyMode.scenarioId);
    const parts: string[] = [
      `${meta.leagueLabel} ${rank}위 (${userRow?.points ?? 0}점)`,
    ];
    if (wonCup) parts.push(`${meta.cupLabel} 우승`);
    if (wonUcl && meta.uclLabel) parts.push(`${meta.uclLabel} 우승`);
    const scenarioIdForTelemetry = state.storyMode.scenarioId;
    const runIdForTelemetry = state.season.runId;
    const starsEarnedForTelemetry = storyChecklist.starsEarned;

    const timer = window.setTimeout(() => {
      const { nextCodex, isNewBest } = recordStoryCompletionInCodex({
        codex: loadStoryCodex(),
        summary: storyChecklist,
        bestSummaryText: parts.join(' · '),
      });
      setStoryCodex(nextCodex);
      setStoryLastNewBest(isNewBest);
      dispatch({ type: 'MARK_STORY_CODEX_RECORDED' });
      if (runIdForTelemetry) {
        void reportStoryModeEvent({
          scenarioId: scenarioIdForTelemetry,
          eventType: 'complete',
          runId: runIdForTelemetry,
          starsEarned: starsEarnedForTelemetry,
        });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state.storyMode, state.season, state.phase, storyChecklist]);

  const queueMasteryToasts = useCallback((ids: readonly MasteryId[]) => {
    if (ids.length > 0) setMasteryUnlocks((prev) => Array.from(new Set([...prev, ...ids])));
  }, []);

  const readMastery = useCallback(
    (): MasteryStorageState => unsavedMasteryRef.current ?? loadLegacyState().mastery ?? createEmptyMasteryState(),
    [],
  );
  const commitMastery = useCallback((next: MasteryStorageState) => {
    const { legacy, saved } = saveMasteryState(next);
    unsavedMasteryRef.current = saved ? null : (legacy.mastery ?? next);
    // and the other way round: a codex that is stored closes only its own notice
    const careerUnsaved = careerUnsavedRef.current;
    setSaveFailed((prev) => !saved || (prev && careerUnsaved));
    setLegacyState(legacy);
  }, []);

  // v14.0 the mastery codex follows the records: it reads them, and writes only its own field
  const totalStoryStars = getTotalStoryStars(storyCodex);
  useEffect(() => {
    const mastery = unsavedMasteryRef.current ?? legacyState.mastery ?? createEmptyMasteryState();
    // what the older records already prove opens quietly, the first time only
    const quiet = !mastery.backfilled;
    const reconcile = (career: GameState) =>
      reconcileMasteryFromLegacy(legacyState, mastery, totalStoryStars, career, new Date().toISOString());
    if (!quiet && reconcile(state).next === legacyState.mastery) return;
    const timer = window.setTimeout(() => {
      // the first pass also reads a career that waits in its slot behind a story or the title
      const { next, newlyUnlocked } = reconcile(
        quiet && (state.storyMode || !state.season) ? (readCareerInMatch() ?? loadSavedGameState()) : state,
      );
      commitMastery(next);
      if (!quiet) queueMasteryToasts(newlyUnlocked);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state, legacyState, totalStoryStars, commitMastery, queueMasteryToasts]);

  const recordMixedTourneyRun = useCallback((run: MasteryCupRun): MasteryId[] => {
    const mastery = readMastery();
    const { next, newlyUnlocked } = advanceMastery(
      mastery,
      applyCupRunToFacts(mastery.facts, run),
      new Date().toISOString(),
    );
    if (next !== mastery) commitMastery(next);
    else {
      // another tab has counted this run: the screen takes over what that one stored
      setLegacyState((prev) =>
        JSON.stringify(prev.mastery) === JSON.stringify(mastery) ? prev : { ...prev, mastery },
      );
    }
    queueMasteryToasts(newlyUnlocked);
    return newlyUnlocked;
  }, [readMastery, commitMastery, queueMasteryToasts]);

  const equipMastery = useCallback((action: MasteryEquipAction) => {
    const mastery = readMastery();
    const next = equipMasteryLook(mastery, action);
    if (next !== mastery) commitMastery(next);
  }, [readMastery, commitMastery]);

  const dismissMasteryToast = useCallback((id: MasteryId) => {
    setMasteryUnlocks((prev) => prev.filter((x) => x !== id));
  }, []);

  // v14.0 the shared draw is in memory now, so a refresh or a copied address does not reopen it
  useEffect(() => {
    clearCupCodeFromUrl();
  }, []);

  const openStoryHub = useCallback(() => {
    setActiveStorySaveAvailable(hasActiveStorySave());
    setStoryCodex(loadStoryCodex());
    setStoryLastNewBest(false);
    dispatch({ type: 'OPEN_STORY_HUB' });
  }, []);

  const enterStorySetup = useCallback((bundle: StoryScenarioDataBundle) => {
    activeStoryBundleRef.current = bundle;
    setStoryLastNewBest(false);
    dispatch({ type: 'ENTER_STORY_SETUP', payload: { bundle } });
  }, []);

  const setStoryManagerTrait = useCallback((traitId: ManagerTraitId) => {
    dispatch({ type: 'SET_STORY_MANAGER_TRAIT', payload: { traitId } });
  }, []);

  const startStorySeason = useCallback(() => {
    const bundle = activeStoryBundleRef.current;
    if (!bundle) return;
    setStoryLastNewBest(false);
    dispatch({ type: 'START_STORY_SEASON', payload: { bundle, seenEventIds: loadStoryCodex().seenEventIds } });
  }, []);

  const resumeStorySave = useCallback((): boolean => {
    const saved = loadSavedStoryGameState();
    if (!saved) {
      setActiveStorySaveAvailable(false);
      return false;
    }
    setCutOffResult(readCutOffResult());
    setStoryLastNewBest(false);
    dispatch({ type: 'RESUME_STORY_SAVE', payload: { savedState: saved } });
    return true;
  }, []);

  const exitStoryToTitle = useCallback(() => {
    setStoryLastNewBest(false);
    dispatch({ type: 'EXIT_STORY_TO_TITLE' });
  }, []);

  const returnToTitle = useCallback(() => {
    resetBlockingModalFlags();
    setGlobalTop15Celebration(null);
    setStoryLastNewBest(false);
    setDreamMatchOpen(false);
    setMixedTourneyOpen(false);
    dispatch({ type: 'RETURN_TO_TITLE' });
  }, [resetBlockingModalFlags]);

  const resumeCareerSave = useCallback((): boolean => {
    const saved = loadSavedGameState();
    if (saved.storyMode || saved.phase === 'title') return false;
    resetBlockingModalFlags();
    setCutOffResult(readCutOffResult());
    dispatch({ type: 'RESUME_CAREER_SAVE', payload: { savedState: withWornMasteryOutfit(saved) } });
    return true;
  }, [resetBlockingModalFlags]);

  const abandonStorySave = useCallback(() => {
    clearActiveStorySave();
    setActiveStorySaveAvailable(false);
  }, []);

  const dismissUnlockToast = useCallback((achievementId: string) => {
    setRecentUnlocks((prev) => prev.filter((id) => id !== achievementId));
  }, []);

  const removeHallOfFameEntry = useCallback((entryId: string) => {
    setLegacyState(deleteHallOfFameEntry(entryId));
  }, []);

  const openLegacyModal = useCallback((tab: LegacyModalTab = 'hof') => {
    setLegacyModalInitialTab(tab);
    setLegacyModalOpen(true);
  }, []);

  const dismissGlobalTop15Celebration = useCallback(() => {
    setGlobalTop15Celebration(null);
  }, []);

  const openDreamMatch = useCallback((opponentId?: string | null) => {
    setLegacyModalOpen(false);
    setMultiplayerOpen(false);
    setMixedTourneyOpen(false);
    setDreamMatchGlobalOpponent(null);
    setDreamMatchInitialOpponentId(opponentId ?? null);
    setDreamMatchOpen(true);
  }, []);

  const openDreamMatchWithGlobalOpponent = useCallback(
    (entry: GlobalHofRankingEntry) => {
      setLegacyModalOpen(false);
      setMultiplayerOpen(false);
      setMixedTourneyOpen(false);
      setDreamMatchInitialOpponentId(null);
      setDreamMatchGlobalOpponent(entry);
      setDreamMatchOpen(true);
    },
    [],
  );

  const closeDreamMatch = useCallback(() => {
    setDreamMatchOpen(false);
    setDreamMatchInitialOpponentId(null);
    setDreamMatchGlobalOpponent(null);
  }, []);

  const openMixedTourney = useCallback(() => {
    setLegacyModalOpen(false);
    setMultiplayerOpen(false);
    setDreamMatchOpen(false);
    setMixedTourneyOpen(true);
  }, []);

  const closeMixedTourney = useCallback(() => {
    setMixedTourneyOpen(false);
    setMixedTourneyCode(null);
  }, []);

  const consumeMixedTourneyCode = useCallback(() => setMixedTourneyCode(null), []);

  const openMultiplayer = useCallback((roomCode?: string | null) => {
    setLegacyModalOpen(false);
    setDreamMatchOpen(false);
    setMixedTourneyOpen(false);
    setMultiplayerInitialRoomCode(roomCode ?? null);
    setMultiplayerOpen(true);
  }, []);

  const closeMultiplayer = useCallback(() => {
    setMultiplayerOpen(false);
    setMultiplayerInitialRoomCode(null);
  }, []);

  const recordDreamMatchOutcome = useCallback(
    (params: {
      historicalTeamId: string;
      outcome: 'W' | 'D' | 'L';
      scoreLabel: string;
    }) => {
      setLegacyState(recordDreamMatchResult(params));
    },
    [],
  );

  const recordTitleMinigameGoal = useCallback(() => {
    const res = recordMinigameGoalAndCheckAchievement({
      clubName: latestStateRef.current.userClub.name,
    });
    if (res.newlyUnlockedIds.length > 0 && res.legacyState) {
      setLegacyState(res.legacyState);
      setRecentUnlocks((prev) =>
        Array.from(new Set([...prev, ...res.newlyUnlockedIds])),
      );
    }
    return {
      totalGoals: res.totalGoals,
      newlyUnlocked: res.newlyUnlockedIds.length > 0,
    };
  }, []);

  const dismissSaveFailed = useCallback(() => setSaveFailed(false), []);

  const value = useMemo<GameContextValue>(
    () => ({
      state,
      saveFailed,
      dismissSaveFailed,
      activeTactic,
      chemistry,
      ratings,
      legacyState,
      legacyModalOpen,
      legacyModalInitialTab,
      setLegacyModalOpen,
      openLegacyModal,
      dreamMatchOpen,
      dreamMatchInitialOpponentId,
      dreamMatchGlobalOpponent,
      openDreamMatch,
      openDreamMatchWithGlobalOpponent,
      closeDreamMatch,
      mixedTourneyOpen,
      mixedTourneyCode,
      openMixedTourney,
      closeMixedTourney,
      consumeMixedTourneyCode,
      recordMixedTourneyRun,
      equipMastery,
      masteryUnlocks,
      dismissMasteryToast,
      globalTop15Celebration,
      dismissGlobalTop15Celebration,
      lastGlobalSubmitResult,
      globalRankingsVersion,
      submitHallOfFameEntryToGlobal,
      multiplayerOpen,
      soloTickerPlaying,
      setSoloTickerPlaying,
      activeBlockingModal,
      blockingModalFlags,
      setBlockingModalFlags,
      multiplayerInitialRoomCode,
      openMultiplayer,
      closeMultiplayer,
      recordDreamMatchOutcome,
      recordTitleMinigameGoal,
      recentUnlocks,
      dismissUnlockToast,
      removeHallOfFameEntry,
      archiveCurrentSeasonNow,
      startNewCareer: () => {
        resetBlockingModalFlags();
        dispatch({ type: 'START_NEW_CAREER' });
      },
      selectClubTier: (tier) => dispatch({ type: 'SELECT_CLUB_TIER', payload: { tier } }),
      runClubBusiness: (action) => dispatch({ type: 'CLUB_BUSINESS', payload: action }),
      proceedToManagerRoulette: () =>
        dispatch({ type: 'PROCEED_TO_MANAGER_ROULETTE' }),
      backToClubSetup: () => dispatch({ type: 'BACK_TO_CLUB_SETUP' }),
      goToManagerRoulette: () => dispatch({ type: 'GO_TO_MANAGER_ROULETTE' }),
      applyUserProfile: (payload) =>
        dispatch({ type: 'APPLY_USER_PROFILE', payload }),
      updateManagerProfile: (patch) =>
        dispatch({ type: 'UPDATE_MANAGER_PROFILE', payload: patch }),
      selectManagerTrait: (traitId) =>
        dispatch({ type: 'SELECT_MANAGER_TRAIT', payload: { traitId } }),
      spinManagerTrait: () => dispatch({ type: 'SPIN_MANAGER_TRAIT' }),
      confirmManagerTrait: () => dispatch({ type: 'CONFIRM_MANAGER_TRAIT' }),
      updateClubProfile: (patch) =>
        dispatch({ type: 'UPDATE_CLUB_PROFILE', payload: patch }),
      setDraftLeaguePool: (leagues) =>
        dispatch({ type: 'SET_DRAFT_LEAGUE_POOL', payload: { leagues } }),
      changeFormation: (formation) =>
        dispatch({ type: 'CHANGE_FORMATION', payload: { formation } }),
      autoOptimizeLineup: () => dispatch({ type: 'AUTO_OPTIMIZE_LINEUP' }),
      optimizeHalftimeStarters: (tactic) =>
        dispatch({ type: 'OPTIMIZE_HALFTIME_STARTERS', payload: { tactic } }),
      setDefaultTactic: (tactic) =>
        dispatch({ type: 'SET_DEFAULT_TACTIC', payload: { tactic } }),
      setTeamStyleAxis: (axis, level, tactic) =>
        dispatch({ type: 'SET_TEAM_STYLE_AXIS', payload: { axis, level, tactic } }),
      resetTeamStyle: () => dispatch({ type: 'RESET_TEAM_STYLE' }),
      startDraft: () => dispatch({ type: 'START_DRAFT' }),
      spinDraftRoulette: () => dispatch({ type: 'SPIN_DRAFT_ROULETTE' }),
      pickDraftPlayer: (player) =>
        dispatch({ type: 'PICK_DRAFT_PLAYER', payload: { player } }),
      autoCompleteDraft: () => dispatch({ type: 'AUTO_COMPLETE_DRAFT' }),
      swapSquadPositions: (from, to) =>
        dispatch({ type: 'SWAP_SQUAD_POSITIONS', payload: { from, to } }),
      selectLeague: (leagueId) => {
        resetBlockingModalFlags();
        dispatch({ type: 'SELECT_LEAGUE', payload: { leagueId } });
      },
      setNextMatchTactic: (tactic) =>
        dispatch({ type: 'SET_NEXT_MATCH_TACTIC', payload: { tactic } }),
      setSkipAutoVariation: (enabled) =>
        dispatch({ type: 'SET_SKIP_AUTO_VARIATION', payload: { enabled } }),
      setNextMatchGambit: (gambit) =>
        dispatch({ type: 'SET_NEXT_MATCH_GAMBIT', payload: { gambit } }),
      startLiveMatch: () => dispatch({ type: 'START_LIVE_MATCH' }),
      enterHalftimeLocker: () => dispatch({ type: 'ENTER_HALFTIME_LOCKER' }),
      applyLiveHalfOutcome: (outcome) => {
        dropWatchedHalf();
        dispatch({ type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome } });
      },
      startSecondHalfBroadcast: (payload) =>
        dispatch({ type: 'START_SECOND_HALF_BROADCAST', payload }),
      applySecondHalfLiveSub: (payload) =>
        dispatch({ type: 'APPLY_SECOND_HALF_LIVE_SUB', payload }),
      applyLiveTouchlineDirectives: (payload) =>
        dispatch({ type: 'APPLY_LIVE_TOUCHLINE_DIRECTIVES', payload }),
      enterExtraTimeBreak: () => dispatch({ type: 'ENTER_EXTRA_TIME_BREAK' }),
      startExtraTimeBroadcast: (payload) =>
        dispatch({ type: 'START_EXTRA_TIME_BROADCAST', payload }),
      enterEtHalftimeLocker: () => dispatch({ type: 'ENTER_ET_HALFTIME_LOCKER' }),
      startEtSecondHalfBroadcast: (payload) =>
        dispatch({ type: 'START_ET_SECOND_HALF_BROADCAST', payload }),
      enterPenaltyShootout: () => dispatch({ type: 'ENTER_PENALTY_SHOOTOUT' }),
      commitLiveMatch: (secondHalfTactic) =>
        dispatch({ type: 'COMMIT_LIVE_MATCH', payload: { secondHalfTactic } }),
      startSoloStreamMatch: () =>
        dispatch({
          type: 'START_SOLO_STREAM_MATCH',
          payload: { stopAtSpotlight: true },
        }),
      enterLiveBroadcastFromStream: (minute, inPenalties = false) =>
        dispatch({
          type: 'ENTER_LIVE_BROADCAST_FROM_STREAM',
          payload: { minute, inPenalties },
        }),
      cancelSoloStreamMatch: () => dispatch({ type: 'CANCEL_SOLO_STREAM_MATCH' }),
      abortStreamAndStartLive2D: (opts) =>
        dispatch({ type: 'ABORT_STREAM_AND_START_LIVE_2D', payload: opts }),
      simulateSingleMatchInstant: (opts) =>
        dispatch({
          type: 'SIMULATE_SINGLE_MATCH_INSTANT',
          payload: {
            stopAtSpotlight: true,
            deferManagerEvents: Boolean(opts?.deferManagerEvents),
          },
        }),
      simulateOneFastRound: (stopAtTransfer, stopAtCup = false) =>
        dispatch({
          type: 'SIMULATE_ONE_FAST_ROUND',
          payload: { stopAtTransfer, stopAtCup, stopAtSpotlight: true },
        }),
      simulateToNextTransfer: () =>
        dispatch({
          type: 'SIMULATE_TO_NEXT_TRANSFER',
          payload: { stopAtSpotlight: true },
        }),
      skipToSeasonEnd: () =>
        dispatch({
          type: 'SKIP_TO_SEASON_END',
          payload: { stopAtSpotlight: true },
        }),
      transferSpinClubs: () => dispatch({ type: 'TRANSFER_SPIN_CLUBS' }),
      transferSubmitOffer: (target, outSlot, cashOfferM) =>
        dispatch({
          type: 'TRANSFER_SUBMIT_OFFER',
          payload: { target, outSlot, cashOfferM },
        }),
      tradeSubmitPackage: (payload) =>
        dispatch({
          type: 'TRADE_SUBMIT_PACKAGE',
          payload,
        }),
      tradeAcceptIncoming: (offerId) =>
        dispatch({
          type: 'TRADE_ACCEPT_INCOMING',
          payload: { offerId },
        }),
      tradeRejectIncoming: (offerId) =>
        dispatch({
          type: 'TRADE_REJECT_INCOMING',
          payload: { offerId },
        }),
      transferCloseWindow: () => dispatch({ type: 'TRANSFER_CLOSE_WINDOW' }),
      hireStaffCoach: (coachId) =>
        dispatch({ type: 'HIRE_STAFF_COACH', payload: { coachId } }),
      skipStaffCoach: () => dispatch({ type: 'SKIP_STAFF_COACH' }),
      dismissFfpOpeningNotice: () =>
        dispatch({ type: 'DISMISS_FFP_OPENING_NOTICE' }),
      dismissKickoffBriefing: () =>
        dispatch({ type: 'DISMISS_KICKOFF_BRIEFING' }),
      dismissMidSeasonReview: () =>
        dispatch({ type: 'DISMISS_MID_SEASON_REVIEW' }),
      dismissMonthlyAwardModal: () =>
        dispatch({ type: 'DISMISS_MONTHLY_AWARD_MODAL' }),
      dismissAdaptationAlert: () =>
        dispatch({ type: 'DISMISS_ADAPTATION_ALERT' }),
      dismissAwakeningAlert: () =>
        dispatch({ type: 'DISMISS_AWAKENING_ALERT' }),
      dismissPremonitionAlert: () =>
        dispatch({ type: 'DISMISS_PREMONITION_ALERT' }),
      toggleFocusedDevelopmentPlayer: (playerId) =>
        dispatch({
          type: 'TOGGLE_FOCUSED_DEVELOPMENT_PLAYER',
          payload: { playerId },
        }),
      markCupCelebrated: () => dispatch({ type: 'MARK_CUP_CELEBRATED' }),
      dismissLeagueFinaleBanner: () =>
        dispatch({ type: 'DISMISS_LEAGUE_FINALE_BANNER' }),
      dismissUclLpStandingsNotice: () =>
        dispatch({ type: 'DISMISS_UCL_LP_STANDINGS_NOTICE' }),
      dismissUclMilestone: (keepChampion) =>
        dispatch({
          type: 'DISMISS_UCL_MILESTONE',
          ...(keepChampion ? { payload: { keepChampion } } : {}),
        }),
      enterUclMode: () => {
        resetBlockingModalFlags();
        dispatch({ type: 'ENTER_UCL_MODE' });
      },
      simulateUclLeaguePhaseToEnd: () =>
        dispatch({
          type: 'SIMULATE_UCL_LEAGUE_PHASE_TO_END',
          payload: { stopAtSpotlight: true },
        }),
      simulateUclPlayoffBye: () =>
        dispatch({ type: 'SIMULATE_UCL_PLAYOFF_BYE' }),
      simulateUclToEnd: () =>
        dispatch({
          type: 'SIMULATE_UCL_TO_END',
          payload: { stopAtSpotlight: true },
        }),
      skipUclToFinalSummary: () => {
        resetBlockingModalFlags();
        dispatch({ type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
      },
      finishUclToSummary: () => {
        resetBlockingModalFlags();
        dispatch({ type: 'FINISH_UCL_TO_SUMMARY' });
      },
      resolveManagerEvent: (choiceId) =>
        dispatch({ type: 'RESOLVE_MANAGER_EVENT', payload: { choiceId } }),
      answerInboxMessage: (itemId, choiceId) =>
        dispatch({ type: 'ANSWER_INBOX_MESSAGE', payload: { itemId, choiceId } }),
      markPhoneRead: (ids) => dispatch({ type: 'MARK_PHONE_READ', payload: { ids } }),
      dismissManagerEventResolution: () =>
        dispatch({ type: 'DISMISS_MANAGER_EVENT_RESOLUTION' }),
      dismissInjuryAlerts: (autoReturnsToAdd) =>
        dispatch({
          type: 'DISMISS_INJURY_ALERTS',
          payload: autoReturnsToAdd ? { autoReturnsToAdd } : undefined,
        }),
      autoReplaceInjuredStarter: (starterSlotIndex, benchIndex, playerId) =>
        dispatch({
          type: 'AUTO_REPLACE_INJURED_STARTER',
          payload: { starterSlotIndex, benchIndex, playerId },
        }),
      dismissInjuryReturnToast: (id) =>
        dispatch({
          type: 'DISMISS_INJURY_RETURN_TOAST',
          payload: id ? { id } : undefined,
        }),
      dismissRolePlaystyleToast: (id) =>
        dispatch({
          type: 'DISMISS_ROLE_PLAYSTYLE_TOAST',
          payload: id ? { id } : undefined,
        }),
      resetGame: () => {
        resetBlockingModalFlags();
        setGlobalTop15Celebration(null);
        setLastGlobalSubmitResult(null);
        dispatch({ type: 'RESET_GAME' });
      },
      returnToTitle,
      resumeCareerSave,
      storyCodex,
      storyChecklist,
      storyLastNewBest,
      activeStorySaveAvailable,
      openStoryHub,
      enterStorySetup,
      setStoryManagerTrait,
      startStorySeason,
      resumeStorySave,
      exitStoryToTitle,
      abandonStorySave,
      enterDynastyOffseason: () => {
        resetBlockingModalFlags();
        dispatch({ type: 'ENTER_DYNASTY_OFFSEASON' });
      },
      offseasonSetStep: (step) =>
        dispatch({ type: 'OFFSEASON_SET_STEP', payload: { step } }),
      offseasonDecideClassic: (playerId, decision) =>
        dispatch({
          type: 'OFFSEASON_DECIDE_CLASSIC',
          payload: { playerId, decision },
        }),
      offseasonDecideExpiringContract: (playerId, decision) =>
        dispatch({
          type: 'OFFSEASON_DECIDE_EXPIRING_CONTRACT',
          payload: { playerId, decision },
        }),
      offseasonDecideBigClubBid: (bidId, decision) =>
        dispatch({
          type: 'OFFSEASON_DECIDE_BIG_CLUB_BID',
          payload: { bidId, decision },
        }),
      offseasonMarkPlayerListed: (playerId) =>
        dispatch({
          type: 'OFFSEASON_MARK_PLAYER_LISTED',
          payload: { playerId },
        }),
      offseasonSellListedPlayer: (payload) =>
        dispatch({
          type: 'OFFSEASON_SELL_LISTED_PLAYER',
          payload,
        }),
      offseasonSelectStaffCoach: (coachId) =>
        dispatch({
          type: 'OFFSEASON_SELECT_STAFF_COACH',
          payload: { coachId },
        }),
      offseasonDecideYouth: (candidatePlayerId, releasePlayerId) =>
        dispatch({
          type: 'OFFSEASON_DECIDE_YOUTH',
          payload: { candidatePlayerId, releasePlayerId },
        }),
      offseasonSpinSummerClubs: (preferredPosition) =>
        dispatch({
          type: 'OFFSEASON_SPIN_SUMMER_CLUBS',
          ...(preferredPosition ? { payload: { preferredPosition } } : {}),
        }),
      offseasonSignBosman: (bosmanTargetId, releasePlayerId) =>
        dispatch({
          type: 'OFFSEASON_SIGN_BOSMAN',
          payload: { bosmanTargetId, releasePlayerId },
        }),
      offseasonTriggerBuyout: (buyoutTargetId, releasePlayerId) =>
        dispatch({
          type: 'OFFSEASON_TRIGGER_BUYOUT',
          payload: { buyoutTargetId, releasePlayerId },
        }),
      offseasonAttemptCashSigning: (targetPlayerId, extraCashOfferM) =>
        dispatch({
          type: 'OFFSEASON_ATTEMPT_CASH_SIGNING',
          payload: { targetPlayerId, extraCashOfferM },
        }),
      offseasonAttemptSummerTrade: (payload) =>
        dispatch({ type: 'OFFSEASON_ATTEMPT_SUMMER_TRADE', payload }),
      offseasonResolveHijack: (matchBid) =>
        dispatch({ type: 'OFFSEASON_RESOLVE_HIJACK', payload: { matchBid } }),
      offseasonEmergencyFill: () =>
        dispatch({ type: 'OFFSEASON_EMERGENCY_FILL' }),
      startNextDynastySeason: () => {
        resetBlockingModalFlags();
        dispatch({ type: 'START_NEXT_DYNASTY_SEASON' });
      },
      transferResolveHijack: (matchBid) =>
        dispatch({ type: 'TRANSFER_RESOLVE_HIJACK', payload: { matchBid } }),
      cashBuyPlayer: (payload) =>
        dispatch({ type: 'CASH_BUY_PLAYER', payload }),
      cashLoanPlayer: (payload) =>
        dispatch({ type: 'CASH_LOAN_PLAYER', payload }),
      cashSellPlayer: (payload) =>
        dispatch({ type: 'CASH_SELL_PLAYER', payload }),
      recordFailedNegotiation: (playerId, message) =>
        dispatch({
          type: 'RECORD_FAILED_NEGOTIATION',
          payload: { playerId, message },
        }),
      recordPitchedSale: (playerId) =>
        dispatch({ type: 'RECORD_PITCHED_SALE', payload: { playerId } }),
      cashDecideMegaOffer: (decision) =>
        dispatch({ type: 'CASH_DECIDE_MEGA_OFFER', payload: { decision } }),
      cashReleasePlayer: (playerId) =>
        dispatch({ type: 'CASH_RELEASE_PLAYER', payload: { playerId } }),
      cashSignFreeAgent: (payload) =>
        dispatch({ type: 'CASH_SIGN_FREE_AGENT', payload }),
      cashResolveHijack: (decision) =>
        dispatch({ type: 'CASH_RESOLVE_HIJACK', payload: { decision } }),
      callUpAcademyYouth: (youthPlayerId, releasePlayerId) =>
        dispatch({
          type: 'CALL_UP_ACADEMY_YOUTH',
          payload: { youthPlayerId, releasePlayerId },
        }),
      signAlwaysFaPlayer: (faPlayerId, releasePlayerId) =>
        dispatch({
          type: 'SIGN_ALWAYS_FA_PLAYER',
          payload: { faPlayerId, releasePlayerId },
        }),
      markNewsRead: () => dispatch({ type: 'MARK_NEWS_READ' }),
      removeDynastyArchiveEntry,
      submitDynastyEntryToGlobal,
      lastDynastySubmitResult,
      setPlayerTactics: (config) =>
        dispatch({ type: 'SET_PLAYER_TACTICS', payload: { config } }),
      setPlayerIndividualRole: (playerId, roleId) =>
        dispatch({
          type: 'SET_PLAYER_INDIVIDUAL_ROLE',
          payload: { playerId, roleId },
        }),
      setFocalPoint: (focalPoint) =>
        dispatch({ type: 'SET_FOCAL_POINT', payload: focalPoint }),
      setSetPieceTaker: (kind, playerId) =>
        dispatch({
          type: 'SET_SET_PIECE_TAKER',
          payload: { kind, playerId },
        }),
      setSubstitutionPolicy: (patch) =>
        dispatch({ type: 'SET_SUBSTITUTION_POLICY', payload: patch }),
      resetPlayerTactics: () => dispatch({ type: 'RESET_PLAYER_TACTICS' }),
      encourageClubhousePlayer: (playerId) =>
        dispatch({ type: 'CLUBHOUSE_ENCOURAGE_PLAYER', payload: { playerId } }),
      completeClubhouseDrill: (payload) =>
        dispatch({ type: 'COMPLETE_CLUBHOUSE_DRILL', payload }),
    }),
    [
      state,
      saveFailed,
      dismissSaveFailed,
      activeTactic,
      chemistry,
      ratings,
      legacyState,
      legacyModalOpen,
      legacyModalInitialTab,
      openLegacyModal,
      dreamMatchOpen,
      dreamMatchInitialOpponentId,
      dreamMatchGlobalOpponent,
      openDreamMatch,
      openDreamMatchWithGlobalOpponent,
      closeDreamMatch,
      mixedTourneyOpen,
      mixedTourneyCode,
      openMixedTourney,
      closeMixedTourney,
      consumeMixedTourneyCode,
      recordMixedTourneyRun,
      equipMastery,
      masteryUnlocks,
      dismissMasteryToast,
      globalTop15Celebration,
      dismissGlobalTop15Celebration,
      lastGlobalSubmitResult,
      lastDynastySubmitResult,
      globalRankingsVersion,
      submitHallOfFameEntryToGlobal,
      submitDynastyEntryToGlobal,
      removeDynastyArchiveEntry,
      multiplayerOpen,
      soloTickerPlaying,
      activeBlockingModal,
      blockingModalFlags,
      setBlockingModalFlags,
      resetBlockingModalFlags,
      multiplayerInitialRoomCode,
      openMultiplayer,
      closeMultiplayer,
      recordDreamMatchOutcome,
      recordTitleMinigameGoal,
      recentUnlocks,
      dismissUnlockToast,
      removeHallOfFameEntry,
      archiveCurrentSeasonNow,
      storyCodex,
      storyChecklist,
      storyLastNewBest,
      activeStorySaveAvailable,
      openStoryHub,
      enterStorySetup,
      setStoryManagerTrait,
      startStorySeason,
      returnToTitle,
      resumeCareerSave,
      resumeStorySave,
      exitStoryToTitle,
      abandonStorySave,
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGame must be used inside GameProvider');
  }
  return ctx;
}
