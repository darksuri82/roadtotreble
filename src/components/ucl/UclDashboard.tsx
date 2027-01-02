import {
  Dumbbell,
  FastForward,
  Gauge,
  GraduationCap,
  ListOrdered,
  Loader2,
  Lock,
  Newspaper,
  Play,
  Radio,
  TrendingUp,
  Trophy,
  Tv,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FORMATION_LIST, FORMATIONS, formatFormationShort } from '../../data/formations';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { SQUAD_RIGHT_PANEL_ID, useRevealSquadPanel } from '../../hooks/useRevealSquadPanel';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { MAX_ALWAYS_FA_SIGNINGS_PER_SEASON } from '../../engine/alwaysFaMarketEngine';
import {
  isEligibleForFocusedDevelopment,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
} from '../../engine/awakeningEngine';
import { ACADEMY_MAX_SLOTS } from '../../engine/youthAcademyEngine';
import {
  computeFullPlayerOvrBreakdown,
  getInjuryTooltip,
  getMoraleLabel,
  getMoraleTier,
  isPlayerActivelyInjured,
} from '../../engine/conditionEngine';
import { didUserWinCup } from '../../engine/cupEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import {
  ensureUclOddsHistories,
  formatUclOddsSubtitle,
  getUclOddsStepInfo,
} from '../../engine/oddsEngine';
import { formatMainPositions } from '../../engine/positionEngine';
import { getUserRank } from '../../engine/standingsEngine';
import { TACTIC_LIST, TACTICS } from '../../engine/tacticEngine';
import {
  didUserWinUcl,
  findNextUserUclLeaguePhaseFixture,
  getUserKnockoutFixtureInfo,
  getUserUclResultLabel,
  UCL_STAGE_LABELS,
} from '../../engine/uclEngine';
import { resolveTwoLegLeader } from '../../engine/twoLegTieRules';
import { useGame } from '../../store/GameContext';
import type { BigMatchSpotlightInfo } from '../../types/game';
import type {
  Club,
  MatchResult,
  PlayerSeasonStats,
  TacticId,
} from '../../types/league';
import type { MpCastLive, MpCastMatch } from '../../types/mpLeague';
import type { Player, SubPosition } from '../../types/player';
import { MAX_INDIVIDUAL_ROLES } from '../../types/tactics';
import type {
  UclKnockoutStage,
  UclKnockoutTie,
  UclPhaseStage,
} from '../../types/ucl';
import { formatDecimal1, formatOddsMultiplier, formatSignedEuroM } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';
import {
  buildPlayerCompetitionBreakdown,
  getPlayerNationalityMeta,
  resolveClubRoster,
  resolvePlayerById,
} from '../../utils/playerLookup';
import { resolveOpponentMatchdayRoster } from '../../engine/opponentMatchdayRoster';
import { AcademyPanel } from '../common/AcademyPanel';
import { ClubSquadModal } from '../common/ClubSquadModal';
import { CompactLiveStandings } from '../common/CompactLiveStandings';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { FreeAgentMarketModal } from '../common/FreeAgentMarketModal';
import { ManagerPhoneSheet, type PhoneTarget } from '../phone/ManagerPhoneSheet';
import { PhoneButton } from '../phone/PhoneButton';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { CoachVariationToggle } from '../league/CoachVariationToggle';
import { coachVariationLine } from '../../engine/tacticalAdaptationEngine';
import { MomNameRating } from '../common/MomNameRating';
import { JerseySvg } from '../common/JerseySvg';
import { LiveOddsModal } from '../common/LiveOddsGraphPanel';
import { ManagerTraitBadgeCard } from '../common/ManagerTraitBadgeCard';
import { MatchDetailModal } from '../common/MatchDetailModal';
import { PenaltyShootoutVisual } from '../common/PenaltyShootoutVisual';
import { PitchBoard, type SlotRef } from '../common/PitchBoard';
import { PixelStatusIcon } from '../common/PixelStatusIcon';
import { SuspensionChip } from '../common/SuspensionChip';
import { PixelTrophySvg } from '../common/PixelTrophySvg';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { PlayerNameButton } from '../common/PlayerNameButton';
import {
  matchResultToCastMatch,
  SOLO_LIVE_INTERMISSION_MS,
  SOLO_LIVE_INTERMISSION_TICK_MS,
} from '../common/SoloLiveScoreboard';
import type { SoloLiveDurationMs } from '../common/SoloLiveScoreboard';
import { StaffCoachBadge } from '../common/StaffCoachBadge';
import { TwoTapConfirmButton } from '../common/TwoTapConfirmButton';
import { NewsFeedModal } from '../common/NewsFeedModal';
import {
  getSeenTrophyCount,
  markTrophiesSeen,
  TrophyCabinetModal,
} from '../common/TrophyCabinetView';
import { resolveEquippedCabinet, resolveShownRelics } from '../../engine/masteryEngine';
import { buildLiveTrophyCabinet } from '../../engine/trophyCabinetEngine';
import {
  LiveMatchBroadcast,
  shouldRenderLiveMatchBroadcast,
} from '../league/LiveMatchBroadcast';
import {
  evaluateBigMatchSpotlight,
  formatSpotlightSkipStopMessage,
  shouldBlockSkipForSpotlight,
} from '../../engine/bigMatchSpotlightEngine';
import {
  canEncourageThisRound,
  getClubhouseEffectiveRound,
} from '../../engine/clubhouseMapEngine';
import {
  loadMatchdayWalkinMode,
  saveMatchdayWalkinMode,
  shouldUseMatchdayWalkin,
} from '../../engine/matchdayRoomEngine';
import type { MatchdayWalkinMode } from '../../types/matchdayRoom';
import { ClubhouseCampusView } from '../clubhouse/ClubhouseCampusView';
import { MatchdayLockerTunnelView } from '../clubhouse/MatchdayLockerTunnelView';
import { MatchDayTacticsRoom } from '../league/MatchDayTacticsRoom';
import { OpponentHistoryLine } from '../league/OpponentHistoryLine';
import {
  SquadGrowthHistoryTab,
  useSquadGrowthOverview,
} from '../league/SquadGrowthHistoryTab';
import { TrainingGroundTab } from '../league/TrainingGroundTab';
import { StoryChecklistTracker } from '../story/StoryChecklistTracker';
import { PlayerTacticsPanel } from '../tactics/PlayerTacticsPanel';
import { TeamStylePanel } from '../tactics/TeamStylePanel';
import { PostMatchTacticsReportCard } from '../tactics/PostMatchTacticsReportCard';
import { secondLegResultLabel } from './uclTieVerdict';
import { UclBracketTree, type LiveTieOverlay } from './UclBracketTree';
import { UclLeaguePhaseFastSimModal } from './UclLeaguePhaseFastSimModal';
import { UclLeaguePhaseStandingsModal } from './UclLeaguePhaseStandingsModal';
import { UclMilestoneModal } from './UclMilestoneModal';
import {
  UclMulticastPopupBoard,
  type SoloUclCastProgress,
} from './UclMulticastPopupBoard';
import { areLiveTieOverlaysEqual } from '../../utils/liveTieOverlayEquality';
import { findStoredMatchReport } from '../../utils/tacticsReportMatch';
import { CUT_OFF_MATCH_NOTE, currentStageLabel } from '../../utils/matchStage';
import { ManagerTacticsEffectsGuide } from '../tactics/ManagerTacticsEffectsGuide';

type UclTab = 'match' | 'standings' | 'bracket' | 'stats' | 'squad' | 'clubhouse';
type SoloUclAutoMode = 'lp' | 'ko_user' | 'ko_spectate';

interface SettledCastHold {
  cast: MpCastLive;
  mode: SoloUclAutoMode;
  playedStage: UclPhaseStage;
  playedLeg: 1 | 2;
  tieId?: string;
}

interface SpectatePrevSnap {
  stage: UclKnockoutStage;
  knockoutLeg: 1 | 2;
  ties: Record<UclKnockoutStage, UclKnockoutTie[]>;
  championTeamId: string | null;
}

const LP_NEXT_ROUND_COUNTDOWN_MS = SOLO_LIVE_INTERMISSION_MS;

function isUclKoStage(stage: UclPhaseStage): stage is UclKnockoutStage {
  return (
    stage === 'playoff' ||
    stage === 'r16' ||
    stage === 'qf' ||
    stage === 'sf' ||
    stage === 'final'
  );
}

function buildSoloCastMatch(
  result: MatchResult,
  label: string,
  options?: {
    aggHomeBefore?: number;
    aggAwayBefore?: number;
    tieId?: string;
    winnerId?: string | null;
    isKnockoutDecider?: boolean;
    awayGoalsRule?: boolean;
  },
): MpCastMatch {
  const base = matchResultToCastMatch(result, label, USER_CLUB_ID);
  let winnerId: string | null = options?.winnerId ?? base.winnerId ?? null;
  if (!winnerId && options?.isKnockoutDecider) {
    const leader = resolveTwoLegLeader({
      aggHomeBefore: options.aggHomeBefore,
      aggAwayBefore: options.aggAwayBefore,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals,
      awayGoalsRule: options.awayGoalsRule,
    });
    if (result.extraTime?.winnerTeamId) {
      winnerId = result.extraTime.winnerTeamId;
    } else if (leader === 'home') {
      winnerId = result.homeTeamId;
    } else if (leader === 'away') {
      winnerId = result.awayTeamId;
    }
  }
  return {
    ...base,
    aggHomeBefore: options?.aggHomeBefore,
    aggAwayBefore: options?.aggAwayBefore,
    tieId: options?.tieId,
    winnerId,
  };
}

export function UclDashboard() {
  const {
    state,
    legacyState,
    activeTactic,
    chemistry,
    ratings,
    setSoloTickerPlaying,
    activeBlockingModal,
    blockingModalFlags,
    setBlockingModalFlags,
    dismissUclLpStandingsNotice,
    dismissUclMilestone,
    changeFormation,
    autoOptimizeLineup,
    setDefaultTactic,
    setNextMatchTactic,
    setTeamStyleAxis,
    resetTeamStyle,
    swapSquadPositions,
    toggleFocusedDevelopmentPlayer,
    callUpAcademyYouth,
    startLiveMatch,
    startSoloStreamMatch,
    cancelSoloStreamMatch,
    abortStreamAndStartLive2D,
    commitLiveMatch,
    simulateSingleMatchInstant,
    simulateUclPlayoffBye,
    simulateUclToEnd,
    finishUclToSummary,
    markNewsRead,
    setPlayerIndividualRole,
    setFocalPoint,
    setSetPieceTaker,
    setSubstitutionPolicy,
    resetPlayerTactics,
  } = useGame();

  const [tab, setTab] = useState<UclTab>('match');
  const [walkinMode, setWalkinMode] = useState<MatchdayWalkinMode>(() =>
    loadMatchdayWalkinMode(),
  );
  const [matchdayRoomOpen, setMatchdayRoomOpen] = useState<boolean>(false);
  const [newsModalOpen, setNewsModalOpen] = useState(false);
  const [phoneTarget, setPhoneTarget] = useState<PhoneTarget | null>(null);
  const [alwaysFaOpen, setAlwaysFaOpen] = useState(false);
  const [uclOddsOpen, setUclOddsOpen] = useState(false);
  // Story mode calls the award by its own name in every screen
  const oddsAwardName = state.storyMode ? '최우수 선수' : '발롱도르';
  const [trophyCabinetOpen, setTrophyCabinetOpen] = useState(false);
  const liveTrophyItems = useMemo(() => buildLiveTrophyCabinet(state), [state]);
  const uclRosters = state.season?.ucl?.aiRosters;
  const shootoutSquads = useMemo(
    () => ({ ...uclRosters, [USER_CLUB_ID]: state.starters }),
    [uclRosters, state.starters],
  );
  const trophySeenKey = `${state.dynasty?.dynastyRunId ?? state.userClub.name}_${state.season?.leagueId ?? 'lg'}`;
  const [seenTrophyCount, setSeenTrophyCount] = useState<number>(() =>
    getSeenTrophyCount(trophySeenKey),
  );
  const hasNewTrophies = liveTrophyItems.length > seenTrophyCount;
  const handleOpenTrophyCabinet = () => {
    markTrophiesSeen(trophySeenKey, liveTrophyItems.length);
    setSeenTrophyCount(liveTrophyItems.length);
    setTrophyCabinetOpen(true);
  };
  const [squadRightTab, setSquadRightTabRaw] = useState<
    'tactics' | 'effects' | 'training' | 'academy' | 'growth' | 'stats'
  >('tactics');
  const [uclRolePickerPlayerId, setUclRolePickerPlayerId] = useState<string | null>(
    null,
  );
  const squadRightRef = useRef<HTMLDivElement | null>(null);
  // v12.88 phone: floating kickoff bar while the match-tab buttons are still below the fold
  const [uclCtaEl, setUclCtaEl] = useState<HTMLDivElement | null>(null);
  const [uclCtaBelowView, setUclCtaBelowView] = useState(false);
  useEffect(() => {
    if (!uclCtaEl || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => {
      setUclCtaBelowView(!entry.isIntersecting && entry.boundingClientRect.top > 0);
    });
    io.observe(uclCtaEl);
    return () => io.disconnect();
  }, [uclCtaEl]);
  const [lpSummaryDismissed, setLpSummaryDismissed] = useState(false);
  const lpFastSimOpen = Boolean(blockingModalFlags.uclLpFastSimOpen);
  const setLpFastSimOpen = useCallback(
    (open: boolean) => {
      setBlockingModalFlags({ uclLpFastSimOpen: open });
    },
    [setBlockingModalFlags],
  );
  const setLpStandingsModalOpen = useCallback(
    (open: boolean) => {
      if (open) {
        setBlockingModalFlags({ uclLpStandingsManualOpen: true });
      } else {
        dismissUclLpStandingsNotice();
        setBlockingModalFlags({ uclLpStandingsManualOpen: false });
      }
    },
    [dismissUclLpStandingsNotice, setBlockingModalFlags],
  );
  const setSkipResultModalOpen = useCallback(
    (open: boolean) => {
      setBlockingModalFlags({ uclSkipResultOpen: open });
    },
    [setBlockingModalFlags],
  );
  const [swapPick, setSwapPick] = useState<SlotRef | null>(null);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
    fallbackStats?: PlayerSeasonStats | null;
    overrideContext?: import('../league/OpponentPitchView').OpponentPlayerInspectContext | null;
  } | null>(null);
  const [inspectedMatch, setInspectedMatch] = useState<MatchResult | null>(null);
  const [inspectedTie, setInspectedTie] = useState<UclKnockoutTie | null>(null);
  const [inspectedClub, setInspectedClub] = useState<Club | null>(null);

  const revealSquadPanel = useRevealSquadPanel();
  const squadRightTabs = useMemo<
    readonly ('tactics' | 'effects' | 'training' | 'academy' | 'growth' | 'stats')[]
  >(() => ['tactics', 'effects', 'training', 'academy', 'growth', 'stats'], []);
  const squadGrowth = useSquadGrowthOverview({
    starters: state.starters,
    bench: state.bench,
    season: state.season,
    storageKey: state.userClub.name,
  });
  const setSquadRightTab = (
    next: 'tactics' | 'effects' | 'training' | 'academy' | 'growth' | 'stats',
  ) => {
    if (next === 'growth') squadGrowth.markSeen();
    setSquadRightTabRaw(next);
  };
  const squadRightSwipeHandlers = useTabSwipeAndKeys({
    tabs: squadRightTabs,
    activeTab: squadRightTab,
    onChangeTab: setSquadRightTab,
    enabled:
      tab === 'squad' &&
      activeBlockingModal === null &&
      !matchdayRoomOpen &&
      !newsModalOpen &&
      phoneTarget === null &&
      !alwaysFaOpen &&
      !uclOddsOpen &&
      !trophyCabinetOpen &&
      !inspected &&
      !inspectedMatch &&
      !inspectedTie &&
      !inspectedClub &&
      !uclRolePickerPlayerId,
    containerRef: squadRightRef,
  });

  // Unified Solo UCL Popup Auto-Advance (League Phase + Knockout 1-leg boundary + Spectate)
  const [autoPopupMode, setAutoPopupModeRaw] = useState<SoloUclAutoMode | null>(
    null,
  );
  const setAutoPopupMode = useCallback(
    (mode: SoloUclAutoMode | null) => {
      setAutoPopupModeRaw(mode);
      setBlockingModalFlags({ uclMulticastActive: mode !== null });
    },
    [setBlockingModalFlags],
  );
  const [liveAutoUserPaused, setLiveAutoUserPaused] = useState(false);
  const [liveAutoDurationMs, setLiveAutoDurationMs] =
    useState<SoloLiveDurationMs>(5000);
  const [settledCastHold, setSettledCastHold] = useState<SettledCastHold | null>(null);
  const [lpNextRoundRemainingMs, setLpNextRoundRemainingMs] = useState<number | null>(null);
  const [lpTacticEditedRound, setLpTacticEditedRound] = useState<number | null>(null);
  const [spectateCast, setSpectateCast] = useState<{
    cast: MpCastLive;
    prevSnap: SpectatePrevSnap;
  } | null>(null);
  const [spectateSettled, setSpectateSettled] = useState(false);
  const [liveOverlays, setLiveOverlays] = useState<Record<string, LiveTieOverlay>>({});

  const committedCastKeyRef = useRef<string | null>(null);
  const pendingSpectateSnapRef = useRef<SpectatePrevSnap | null>(null);

  const season = state.season;
  const ucl = season?.ucl ?? null;
  // v12.88 the league-phase result card belongs to the gap before the knockout: once the 16강 is drawn,
  // the user is out of a knockout tie or the competition is over, it no longer stays on top
  const showLpSummary =
    !lpSummaryDismissed &&
    Boolean(
      ucl &&
        ucl.leaguePhaseRound >= 8 &&
        !ucl.isDirectR16 &&
        !ucl.completed &&
        (ucl.ties.r16?.length ?? 0) === 0 &&
        (ucl.userEliminatedAt === null || ucl.userEliminatedAt === 'league_phase'),
    );
  const pendingMilestone = ucl?.pendingMilestoneStage ?? null;

  const streamHalftime = season?.liveHalftime?.streamAutoMode
    ? season.liveHalftime
    : null;
  const liveTickerPlaying = Boolean(
    streamHalftime || (autoPopupMode === 'ko_spectate' && spectateCast && !spectateSettled),
  );

  useEffect(() => {
    let scrollTimer: number | null = null;
    const handleGoToTactics = () => {
      setLiveAutoUserPaused(true);
      setTab('squad');
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrollTimer = null;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 60);
    };
    window.addEventListener('rtt:go-to-tactics', handleGoToTactics);
    return () => {
      window.removeEventListener('rtt:go-to-tactics', handleGoToTactics);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
    };
  }, []);

  const isTransferOpen = Boolean(season?.transferMarket.isOpen);
  const hasPendingStaffCoach = Boolean(
    season?.staffCoach?.pendingSelection &&
      season.staffCoach.offeredCoachIds.length > 0,
  );
  const hasPendingInjury = Boolean(
    season?.pendingInjuryAlerts && season.pendingInjuryAlerts.length > 0,
  );
  const hasPendingAwakening = Boolean(
    season?.pendingAwakeningAlerts && season.pendingAwakeningAlerts.length > 0,
  );
  const hasPendingPremonition = Boolean(
    season?.pendingPremonitionAlerts &&
      season.pendingPremonitionAlerts.length > 0,
  );
  const hasPendingAdaptation = Boolean(
    season?.tacticalAdaptation?.pendingAlert,
  );
  const hasPendingEvent = Boolean(
    season?.managerEvents?.activeEvent || season?.managerEvents?.lastResolution,
  );
  const hasActive2DBroadcast = Boolean(
    season?.liveHalftime && !season.liveHalftime.streamAutoMode,
  );

  // Keep global soloTickerPlaying synced ONLY while a live clock is actively streaming (blocks spoilers before FT)
  useEffect(() => {
    setSoloTickerPlaying(liveTickerPlaying);
  }, [liveTickerPlaying, setSoloTickerPlaying]);

  // Auto-pause League Phase loop if an injury alert arrives so user confirms resume intentionally
  useEffect(() => {
    if (autoPopupMode !== 'lp' || !hasPendingInjury) return;
    const t = window.setTimeout(() => setLiveAutoUserPaused(true), 0);
    return () => window.clearTimeout(t);
  }, [autoPopupMode, hasPendingInjury]);

  useEffect(() => {
    return () => {
      setSoloTickerPlaying(false);
    };
  }, [setSoloTickerPlaying]);

  // Build live MpCastLive from uncommitted solo stream preview
  const streamCast = useMemo<MpCastLive | null>(() => {
    if (!streamHalftime?.fullMatchResult) return null;
    const label =
      streamHalftime.competitionLabel ||
      (ucl?.stage === 'league_phase'
        ? `UCL 리그 페이즈 ${streamHalftime.round}R`
        : 'UEFA 챔피언스리그');
    const activeKoInfo =
      ucl && isUclKoStage(ucl.stage)
        ? getUserKnockoutFixtureInfo(ucl, USER_CLUB_ID)
        : null;
    const match = buildSoloCastMatch(streamHalftime.fullMatchResult, label, {
      aggHomeBefore: streamHalftime.aggHomeBeforeMatch,
      aggAwayBefore: streamHalftime.aggAwayBeforeMatch,
      tieId: activeKoInfo?.tie.id,
      isKnockoutDecider: streamHalftime.isKnockoutDecider,
      awayGoalsRule: streamHalftime.awayGoalsRule,
    });
    return {
      key: `solo-ucl-cast:${streamHalftime.fixtureId}`,
      title: label,
      matches: [match],
    };
  }, [streamHalftime, ucl]);

  // Resolve spectated 1-leg knockout cast immediately after simulateSingleMatchInstant updates ucl
  useEffect(() => {
    const snap = pendingSpectateSnapRef.current;
    if (!snap || !ucl) return;
    const tiesAfter = ucl.ties[snap.stage] ?? [];
    const prevTieById = new Map(
      (snap.ties[snap.stage] ?? []).map((t) => [t.id, t]),
    );
    const stageLabel = UCL_STAGE_LABELS[snap.stage];
    const title =
      snap.stage === 'final'
        ? `UCL ${stageLabel}`
        : `UCL ${stageLabel} ${snap.knockoutLeg}차전`;
    const matches: MpCastMatch[] = [];
    for (const tie of tiesAfter) {
      const res =
        snap.stage === 'final' || snap.knockoutLeg === 1 ? tie.leg1 : tie.leg2;
      if (!res) continue;
      const prev = prevTieById.get(tie.id);
      const isDecider = snap.stage === 'final' || snap.knockoutLeg === 2;
      matches.push(
        buildSoloCastMatch(res, title, {
          aggHomeBefore:
            snap.stage !== 'final' && snap.knockoutLeg === 2
              ? (prev?.aggTeamA ?? 0)
              : undefined,
          aggAwayBefore:
            snap.stage !== 'final' && snap.knockoutLeg === 2
              ? (prev?.aggTeamB ?? 0)
              : undefined,
          tieId: tie.id,
          winnerId: isDecider ? tie.winnerId : null,
          isKnockoutDecider: isDecider,
        }),
      );
    }
    const castKey = `solo-ucl-spectate:${snap.stage}:leg${snap.knockoutLeg}:${matches.map((m) => m.key).join('|')}`;
    const timer = window.setTimeout(() => {
      pendingSpectateSnapRef.current = null;
      if (matches.length === 0) {
        setAutoPopupMode(null);
        setSpectateCast(null);
        setSpectateSettled(false);
        return;
      }
      setSpectateCast({
        cast: { key: castKey, title, matches },
        prevSnap: snap,
      });
      setSpectateSettled(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ucl, setAutoPopupMode]);

  const activePopupCast: MpCastLive | null = useMemo(() => {
    if (!autoPopupMode) return null;
    if (autoPopupMode === 'ko_spectate') {
      return spectateCast?.cast ?? null;
    }
    return streamCast ?? settledCastHold?.cast ?? null;
  }, [autoPopupMode, spectateCast, streamCast, settledCastHold]);

  const isPopupBlockedByOtherModal =
    activeBlockingModal !== null ||
    hasPendingStaffCoach ||
    isTransferOpen ||
    hasPendingInjury ||
    hasPendingAwakening ||
    hasPendingPremonition ||
    hasPendingAdaptation ||
    hasPendingEvent ||
    hasActive2DBroadcast ||
    lpFastSimOpen;

  const uclAutoPopupVisible = Boolean(
    autoPopupMode && activePopupCast && !isPopupBlockedByOtherModal,
  );

  const canPlayNextUserLpMatch = Boolean(
    season &&
      ucl &&
      !ucl.completed &&
      !ucl.userEliminatedAt &&
      ucl.stage === 'league_phase' &&
      ucl.leaguePhaseRound < 8,
  );

  const canPlayNextUserKoMatch = Boolean(
    season &&
      ucl &&
      !ucl.completed &&
      !ucl.userEliminatedAt &&
      isUclKoStage(ucl.stage) &&
      getUserKnockoutFixtureInfo(ucl, USER_CLUB_ID),
  );

  const stopUclLiveAuto = useCallback(() => {
    if (activePopupCast?.key) {
      committedCastKeyRef.current = activePopupCast.key;
    }
    pendingSpectateSnapRef.current = null;
    setAutoPopupMode(null);
    setLiveAutoUserPaused(false);
    setSettledCastHold(null);
    setLpNextRoundRemainingMs(null);
    setLpTacticEditedRound(null);
    setSpectateCast(null);
    setSpectateSettled(false);
    setLiveOverlays({});
    cancelSoloStreamMatch();
    setSoloTickerPlaying(false);
  }, [
    activePopupCast,
    cancelSoloStreamMatch,
    setSoloTickerPlaying,
    setAutoPopupMode,
  ]);

  const [uclSpotlightStopNotice, setUclSpotlightStopNotice] = useState<{
    message: string;
    matchKey: string;
  } | null>(null);
  const pendingUclSkipCheckRef = useRef(false);

  const currentUclSpotlight = useMemo<BigMatchSpotlightInfo | null>(() => {
    if (!season || !ucl || ucl.completed || ucl.userEliminatedAt || state.storyMode) {
      return null;
    }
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
      dynasty: state.dynasty,
      userSquad: [...state.starters, ...state.bench],
      opponentClub: oppClub,
      opponentRoster: ucl.aiRosters[oppId] ?? [],
      competition: 'ucl',
      round: nextFixture.round,
      uclStage: ucl.stage,
      uclLeg: ucl.stage === 'final' ? null : ucl.knockoutLeg,
      isStoryMode: Boolean(state.storyMode),
    });
  }, [season, ucl, state.storyMode, state.dynasty, state.starters, state.bench]);

  const isCurrentUclMandatory2D = shouldBlockSkipForSpotlight(
    currentUclSpotlight,
    { isStoryMode: Boolean(state.storyMode) },
  );
  const currentUclMatchKey = `${ucl?.stage ?? ''}:${ucl?.knockoutLeg ?? 1}:${ucl?.leaguePhaseRound ?? 0}:${currentUclSpotlight?.opponentClubId ?? ''}`;
  const activeUclSpotlightStopNotice =
    uclSpotlightStopNotice && uclSpotlightStopNotice.matchKey === currentUclMatchKey
      ? uclSpotlightStopNotice.message
      : null;

  useEffect(() => {
    if (!pendingUclSkipCheckRef.current) return;
    pendingUclSkipCheckRef.current = false;
    if (isCurrentUclMandatory2D && currentUclSpotlight) {
      const t = window.setTimeout(() => {
        setUclSpotlightStopNotice({
          message: formatSpotlightSkipStopMessage(currentUclSpotlight),
          matchKey: currentUclMatchKey,
        });
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [isCurrentUclMandatory2D, currentUclSpotlight, currentUclMatchKey]);

  const startLpAutoSim = useCallback(() => {
    if (!canPlayNextUserLpMatch) return;
    setLiveAutoUserPaused(false);
    setSettledCastHold(null);
    setLpNextRoundRemainingMs(null);
    setLpTacticEditedRound(null);
    setSpectateCast(null);
    setSpectateSettled(false);
    setAutoPopupMode('lp');
    startSoloStreamMatch();
  }, [canPlayNextUserLpMatch, startSoloStreamMatch, setAutoPopupMode]);

  const startKoAutoSimSingleLeg = useCallback(() => {
    if (!ucl || ucl.completed || !isUclKoStage(ucl.stage)) return;
    if (isCurrentUclMandatory2D && currentUclSpotlight) {
      stopUclLiveAuto();
      setUclSpotlightStopNotice({
        message: formatSpotlightSkipStopMessage(currentUclSpotlight),
        matchKey: currentUclMatchKey,
      });
      return;
    }
    setLiveAutoUserPaused(false);
    setSettledCastHold(null);
    setLpNextRoundRemainingMs(null);
    setLiveOverlays({});
    // User alive and playing in this knockout leg
    if (!ucl.userEliminatedAt && getUserKnockoutFixtureInfo(ucl, USER_CLUB_ID)) {
      setSpectateCast(null);
      setSpectateSettled(false);
      setAutoPopupMode('ko_user');
      startSoloStreamMatch();
      return;
    }
    // User eliminated or Top-8 Playoff bye: spectate 1 leg of the current knockout stage
    pendingSpectateSnapRef.current = {
      stage: ucl.stage,
      knockoutLeg: ucl.stage === 'final' ? 1 : ucl.knockoutLeg,
      ties: ucl.ties,
      championTeamId: ucl.championTeamId,
    };
    setSpectateCast(null);
    setSpectateSettled(false);
    setAutoPopupMode('ko_spectate');
    simulateSingleMatchInstant();
  }, [
    ucl,
    isCurrentUclMandatory2D,
    currentUclSpotlight,
    currentUclMatchKey,
    stopUclLiveAuto,
    startSoloStreamMatch,
    simulateSingleMatchInstant,
    setAutoPopupMode,
  ]);

  const handleCastSettled = useCallback(
    (castKey: string) => {
      if (autoPopupMode === 'ko_spectate') {
        setSpectateSettled(true);
        return;
      }
      if (!ucl || !streamCast || streamCast.key !== castKey) return;
      // Atomic idempotency guard: never double-commit the same match
      if (committedCastKeyRef.current === castKey) return;
      committedCastKeyRef.current = castKey;

      const playedStage = ucl.stage;
      const playedLeg: 1 | 2 =
        playedStage === 'final' ? 1 : ucl.knockoutLeg;
      const activeKoInfo = isUclKoStage(playedStage)
        ? getUserKnockoutFixtureInfo(ucl, USER_CLUB_ID)
        : null;
      const mode: SoloUclAutoMode =
        autoPopupMode ?? (playedStage === 'league_phase' ? 'lp' : 'ko_user');

      setSettledCastHold({
        cast: streamCast,
        mode,
        playedStage,
        playedLeg,
        tieId: activeKoInfo?.tie.id,
      });

      setSoloTickerPlaying(false);
      commitLiveMatch();

      if (mode === 'lp' && playedStage === 'league_phase' && ucl.leaguePhaseRound + 1 < 8) {
        setLpNextRoundRemainingMs(LP_NEXT_ROUND_COUNTDOWN_MS);
      } else {
        setLpNextRoundRemainingMs(null);
      }
    },
    [autoPopupMode, ucl, streamCast, commitLiveMatch, setSoloTickerPlaying],
  );

  // League Phase round-to-round countdown (pauses cleanly when liveAutoUserPaused or popup blocked)
  useEffect(() => {
    if (
      autoPopupMode !== 'lp' ||
      lpNextRoundRemainingMs === null ||
      liveAutoUserPaused ||
      isPopupBlockedByOtherModal ||
      Boolean(streamHalftime)
    ) {
      return;
    }
    if (!canPlayNextUserLpMatch) {
      const clearT = window.setTimeout(() => setLpNextRoundRemainingMs(null), 0);
      return () => window.clearTimeout(clearT);
    }
    if (lpNextRoundRemainingMs <= 0) {
      const launchT = window.setTimeout(() => {
        setLpNextRoundRemainingMs(null);
        setSettledCastHold(null);
        startSoloStreamMatch();
      }, 0);
      return () => window.clearTimeout(launchT);
    }
    const tickT = window.setTimeout(() => {
      setLpNextRoundRemainingMs((prev) =>
        prev === null ? null : Math.max(0, prev - SOLO_LIVE_INTERMISSION_TICK_MS),
      );
    }, SOLO_LIVE_INTERMISSION_TICK_MS);
    return () => window.clearTimeout(tickT);
  }, [
    autoPopupMode,
    lpNextRoundRemainingMs,
    liveAutoUserPaused,
    isPopupBlockedByOtherModal,
    streamHalftime,
    canPlayNextUserLpMatch,
    startSoloStreamMatch,
  ]);

  const handleStopAndDirectPlay = useCallback(
    (snapshot: SoloUclCastProgress) => {
      const curKey = activePopupCast?.key ?? null;
      const alreadyCommitted = Boolean(
        snapshot.settled ||
          settledCastHold !== null ||
          (curKey && committedCastKeyRef.current === curKey),
      );
      pendingSpectateSnapRef.current = null;
      setAutoPopupMode(null);
      setLiveAutoUserPaused(false);
      setSettledCastHold(null);
      setLpNextRoundRemainingMs(null);
      setSpectateCast(null);
      setSpectateSettled(false);
      setLiveOverlays({});
      dismissUclMilestone(true);
      setSoloTickerPlaying(false);

      if (!alreadyCommitted) {
        // Anti-save-scum: resume the exact in-progress match in 2D broadcast at current minute
        abortStreamAndStartLive2D({
          minute: snapshot.minute,
          inPenalties: snapshot.inPenalties,
        });
      } else if (canPlayNextUserLpMatch || canPlayNextUserKoMatch) {
        // Previous match already committed: jump directly into the next match's 2D live broadcast
        startLiveMatch();
      }
    },
    [
      activePopupCast,
      settledCastHold,
      canPlayNextUserLpMatch,
      canPlayNextUserKoMatch,
      abortStreamAndStartLive2D,
      startLiveMatch,
      setSoloTickerPlaying,
      setAutoPopupMode,
      dismissUclMilestone,
    ],
  );

  const handleQuickSkipFromLpPopup = useCallback(() => {
    stopUclLiveAuto();
    setLpSummaryDismissed(false);
    setLpFastSimOpen(true);
  }, [stopUclLiveAuto, setLpFastSimOpen]);

  const handleCastLiveOverlays = useCallback(
    (overlays: Record<string, LiveTieOverlay>) => {
      // v12.61: identical overlays keep the same object, so the board's publish never re-renders us
      setLiveOverlays((prev) => (areLiveTieOverlaysEqual(prev, overlays) ? prev : overlays));
    },
    [],
  );

  const openPlayerById = (
    playerId: string,
    fallbackStats?: PlayerSeasonStats | null,
  ) => {
    const resolved = resolvePlayerById({
      playerId,
      starters: state.starters,
      bench: state.bench,
      season,
      fallbackStats,
    });
    if (resolved) {
      setInspected({ player: resolved, fallbackStats: fallbackStats ?? null });
    }
  };

  const clubsById = useMemo<Record<string, Club>>(() => {
    if (!ucl) return {};
    return Object.fromEntries(ucl.clubs.map((c) => [c.id, c]));
  }, [ucl]);

  const teamEntryById = useMemo(() => {
    if (!ucl) return {};
    return Object.fromEntries(ucl.teams.map((t) => [t.club.id, t]));
  }, [ucl]);

  const uclLeaders = useMemo(() => {
    if (!season) return { scorers: [], assisters: [], ratings: [] };
    const list = Object.values(season.uclPlayerStats).filter(
      (s) => s.appearances > 0,
    );
    return {
      scorers: [...list]
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
        .slice(0, 12),
      assisters: [...list]
        .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
        .slice(0, 12),
      ratings: [...list]
        .filter((s) => s.appearances >= 2)
        .sort((a, b) => b.avgRating - a.avgRating || b.goals - a.goals)
        .slice(0, 12),
    };
  }, [season]);

  const uclOddsHistories = useMemo(() => {
    if (!season || !ucl) {
      return { uclTitleOddsHistory: [], ballonDorOddsHistory: [] };
    }
    return ensureUclOddsHistories({
      season,
      userStarters: state.starters,
      userBench: state.bench,
    });
  }, [season, ucl, state.starters, state.bench]);

  if (!season || !ucl) return null;

  const userUclRank = getUserRank(ucl.standings, USER_CLUB_ID);
  const userWonUcl = didUserWinUcl(ucl, USER_CLUB_ID);
  const userWonLeague = getUserRank(season.standings, USER_CLUB_ID) === 1;
  const userWonCup = didUserWinCup(season.cup, USER_CLUB_ID);
  const isUserTreble = userWonLeague && userWonCup && userWonUcl;
  const championClub = ucl.championTeamId ? clubsById[ucl.championTeamId] : null;
  const userEliminated = Boolean(ucl.userEliminatedAt);

  const nextLeaguePhaseFixture =
    ucl.stage === 'league_phase'
      ? findNextUserUclLeaguePhaseFixture(ucl, USER_CLUB_ID)
      : null;
  const nextKnockoutInfo =
    ucl.stage !== 'league_phase' && ucl.stage !== 'completed'
      ? getUserKnockoutFixtureInfo(ucl, USER_CLUB_ID)
      : null;

  const nextFixture = nextLeaguePhaseFixture ?? nextKnockoutInfo?.fixture ?? null;
  const nextHome = nextFixture ? clubsById[nextFixture.homeTeamId] : null;
  const nextAway = nextFixture ? clubsById[nextFixture.awayTeamId] : null;
  const isUserNextMatch = Boolean(nextFixture && !userEliminated && !ucl.completed);
  const isUserHomeUclNext = Boolean(nextHome && nextHome.id === USER_CLUB_ID);
  const uclNextOpponent =
    isUserNextMatch && nextHome && nextAway
      ? isUserHomeUclNext
        ? nextAway
        : nextHome
      : null;
  const uclNextOppEntry = uclNextOpponent
    ? teamEntryById[uclNextOpponent.id]
    : undefined;
  // the men who start against me (the same picker the match uses), then the bench
  const uclNextOppRoster = (() => {
    if (!uclNextOpponent) return [];
    const squads = { season, userStarters: state.starters, userBench: state.bench };
    const matchday = resolveOpponentMatchdayRoster({ ...squads, competition: 'ucl', club: uclNextOpponent });
    return matchday.length > 0
      ? matchday
      : resolveClubRoster({ ...squads, clubId: uclNextOpponent.id, club: uclNextOpponent });
  })();
  const uclFirstLegBanner =
    nextKnockoutInfo &&
    nextHome &&
    nextAway &&
    nextKnockoutInfo.aggHomeBeforeMatch !== undefined &&
    nextKnockoutInfo.aggAwayBeforeMatch !== undefined
      ? {
          stageLabel: UCL_STAGE_LABELS[nextKnockoutInfo.tie.stage],
          homeName: nextHome.shortName,
          awayName: nextAway.shortName,
          homeLeg1Goals: nextKnockoutInfo.aggHomeBeforeMatch,
          awayLeg1Goals: nextKnockoutInfo.aggAwayBeforeMatch,
          isUserHomeLeg2: isUserHomeUclNext,
          ...(nextKnockoutInfo.awayGoalsRule ? { awayGoalsRule: true } : {}),
        }
      : null;

  const handleEnterUcl2DMatch = () => {
    if (
      uclNextOpponent &&
      shouldUseMatchdayWalkin({
        mode: walkinMode,
        isSpotlight: Boolean(currentUclSpotlight),
        isKnockoutOrCup: ucl.stage !== 'league_phase',
        isStoryMode: Boolean(state.storyMode),
        isMultiplayer: false,
      })
    ) {
      setMatchdayRoomOpen(true);
      return;
    }
    startLiveMatch();
  };

  const handleSquadSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (!swapPick) {
      setSwapPick({ area, index });
      return;
    }
    if (swapPick.area === area && swapPick.index === index) {
      setSwapPick(null);
      return;
    }
    swapSquadPositions(swapPick, { area, index });
    setSwapPick(null);
  };

  const inspectedBreakdown = inspected
    ? buildPlayerCompetitionBreakdown(
        inspected.player.id,
        season,
        inspected.fallbackStats,
      )
    : null;

  const academyYouth = season.academyYouth ?? [];
  const academyGrowthEvents = season.academyGrowthEvents ?? [];
  const hasAcademyBreakthrough = academyYouth.some((p) =>
    Boolean(p.academyBreakthroughTag),
  );
  const faSigningsRemaining = Math.max(
    0,
    MAX_ALWAYS_FA_SIGNINGS_PER_SEASON - (season.faSigningsUsed ?? 0),
  );

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-5 space-y-5">
      {/* Live Match Broadcast Modal (reuses full 2D pitch + Slow-Mo + Stamina + ET/PK!) */}
      {shouldRenderLiveMatchBroadcast(season.liveHalftime) && (
        <LiveMatchBroadcast clubsById={clubsById} />
      )}

      {/* v12.88 phone: floating kickoff bar while the match-tab buttons are below the fold */}
      {tab === 'match' &&
        uclCtaEl &&
        uclCtaBelowView &&
        !lpFastSimOpen &&
        autoPopupMode === null &&
        !liveTickerPlaying &&
        activeBlockingModal === null &&
        !shouldRenderLiveMatchBroadcast(season.liveHalftime) && (
          <div className="sm:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => {
                setUclSpotlightStopNotice(null);
                stopUclLiveAuto();
                handleEnterUcl2DMatch();
              }}
              className="btn-primary w-full min-h-11 gap-2 px-4 text-sm"
            >
              <Play className="h-4 w-4 fill-current" />
              {isCurrentUclMandatory2D ? '2D 중계 입장' : '경기 진행 (2D 중계)'}
            </button>
          </div>
        )}

      {/* UCL League Phase Animated Fast-Sim Modal */}
      <UclLeaguePhaseFastSimModal
        open={lpFastSimOpen}
        clubsById={clubsById}
        onSelectMatch={(m) => {
          setInspectedTie(null);
          setInspectedMatch(m);
        }}
        onFinishAndOpenStandings={() => {
          setLpFastSimOpen(false);
          setLpStandingsModalOpen(true);
        }}
        onClose={() => setLpFastSimOpen(false)}
      />

      {/* UCL 36-Team League Phase Standings Popup Modal */}
      {activeBlockingModal === 'ucl_lp_standings' && (
        <UclLeaguePhaseStandingsModal
          key={`ucl-lp-standings-${ucl.leaguePhaseRound}`}
          ucl={ucl}
          clubsById={clubsById}
          teamEntryById={teamEntryById}
          onInspectClub={(c) => setInspectedClub(c)}
          onGoToBracket={() => setTab('bracket')}
          onClose={() => setLpStandingsModalOpen(false)}
        />
      )}

      {/* UCL Knockout Round Advancement & Grand Champion Celebration Modal */}
      {activeBlockingModal === 'ucl_milestone' && pendingMilestone && (
        <UclMilestoneModal
          key={`ucl-milestone-${pendingMilestone}`}
          milestone={pendingMilestone}
          ucl={ucl}
          leagueId={season.leagueId}
          userClub={state.userClub}
          managerName={state.manager.name}
          managerAvatar={state.manager.avatar}
          clubsById={clubsById}
          uclPlayerStats={season.uclPlayerStats}
          isTreble={isUserTreble}
          onClose={() => dismissUclMilestone(false)}
          onGoToSummary={
            pendingMilestone === 'champion' ? finishUclToSummary : undefined
          }
        />
      )}

      {/* Club Squad Modal */}
      <ClubSquadModal
        club={inspectedClub}
        roster={
          inspectedClub
            ? resolveClubRoster({
                clubId: inspectedClub.id,
                club: inspectedClub,
                season,
                userStarters: state.starters,
                userBench: state.bench,
              })
            : []
        }
        statsMap={season.uclPlayerStats}
        staffCoachId={
          inspectedClub?.id === USER_CLUB_ID
            ? (season.staffCoach?.hiredCoachId ?? null)
            : null
        }
        conditionMap={season.playerConditions}
        onSelectPlayer={(player) => {
          setInspectedClub(null);
          setInspected({ player });
        }}
        onClose={() => setInspectedClub(null)}
      />

      {/* Match / Tie Detail Modal */}
      <MatchDetailModal
        key={inspectedTie?.id ?? inspectedMatch?.fixtureId ?? 'ucl-detail'}
        match={inspectedMatch}
        tie={inspectedTie}
        clubsById={clubsById}
        onSelectPlayer={(playerId) => openPlayerById(playerId)}
        findReport={(m) => findStoredMatchReport(m, season)}
        onClose={() => {
          setInspectedMatch(null);
          setInspectedTie(null);
        }}
      />

      {/* Player Inspector */}
      {inspected && (() => {
        const starterIdx = state.starters.findIndex(
          (p) => p?.id === inspected.player.id,
        );
        const isUserPlayer =
          starterIdx >= 0 ||
          state.bench.some((p) => p?.id === inspected.player.id);
        const oppCtx = inspected.overrideContext;
        const resolvedSubPos =
          inspected.slotSubPosition ??
          oppCtx?.slotSubPosition ??
          (starterIdx >= 0
            ? FORMATIONS[state.formation]?.slots[starterIdx]?.subPosition
            : undefined);
        const resolvedSyn = isUserPlayer
          ? (Object.values(chemistry.slotSynergies).find(
              (s) => s.playerId === inspected.player.id,
            ) ?? null)
          : (oppCtx?.slotSynergy ?? null);
        const resolvedMgrTrait = isUserPlayer
          ? state.manager.traitId
          : (oppCtx?.managerTraitId ?? null);
        return (
          <PlayerDetailModal
            player={inspected.player}
            slotSubPosition={resolvedSubPos}
            slotSynergy={resolvedSyn}
            managerTraitId={resolvedMgrTrait}
            managerRating={isUserPlayer ? undefined : oppCtx?.managerRating}
            seasonStats={inspectedBreakdown?.total ?? null}
            competitionStats={inspectedBreakdown}
            condition={season.playerConditions?.[inspected.player.id] ?? null}
            comparePool={
              isUserPlayer ? [...state.starters, ...state.bench].filter((p): p is Player => p !== null) : undefined
            }
            onClose={() => setInspected(null)}
          />
        );
      })()}

      {state.storyMode && <StoryChecklistTracker />}

      {/* Modern Phase 2 UCL Header */}
      <div className="rounded-lg border border-sky-500/30 bg-ucl p-3.5 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="hud-eyebrow text-sky-300">
                  {ucl.isDirectR16
                    ? `${ucl.seasonLabel ?? 'UCL'} · 16강 토너먼트`
                    : 'UCL'}
                </span>
                <span className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200">
                  {UCL_STAGE_LABELS[ucl.stage]}
                  {ucl.stage === 'league_phase'
                    ? ` ${ucl.leaguePhaseRound}/8R`
                    : ucl.stage !== 'completed' && ucl.stage !== 'final'
                      ? ` · ${ucl.knockoutLeg}차전`
                      : ''}
                </span>
                <InfoHelpButton
                  title="챔피언스리그 진행 방식"
                  align="left"
                  guideTab="legacy"
                  guideSection="guide-legacy-competitions"
                  items={
                    ucl.isDirectR16
                      ? [
                          '그 시즌 실제 16강에 오른 16팀으로 16강부터 치릅니다.',
                          ucl.awayGoalsRule
                            ? '16강~4강은 홈과 원정 합산입니다. 같으면 원정 골이 많은 팀이 오르고, 그것도 같으면 연장과 승부차기입니다.'
                            : '16강~4강은 홈과 원정 합산입니다. 같으면 연장과 승부차기입니다.',
                          '결승은 단판입니다. 비기면 연장과 승부차기로 갑니다.',
                        ]
                      : [
                          '리그 페이즈는 8경기입니다. 1~8위는 16강 직행, 9~24위는 플레이오프, 25~36위는 탈락입니다.',
                          '플레이오프부터 4강까지는 홈과 원정 합산입니다. 같으면 연장과 승부차기입니다.',
                          '결승은 단판입니다. 비기면 연장과 승부차기로 갑니다.',
                        ]
                  }
                />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <h1 className="hud-title hud-title--sky min-w-0 truncate text-base sm:text-xl">
                  {state.userClub.name} {ucl.seasonLabel ?? '챔피언스리그'}
                </h1>
                {season.staffCoach?.hiredCoachId && (
                  <StaffCoachBadge
                    coachId={season.staffCoach.hiredCoachId}
                    activeTactic={activeTactic}
                    compact
                  />
                )}
                {!state.storyMode &&
                  (season.commercialDecisionLogs?.length ?? 0) > 0 && (() => {
                    const pendingM = season.pendingCommercialRevenueM ?? 0;
                    const logs = season.commercialDecisionLogs ?? [];
                    return (
                      <span className="inline-flex items-center gap-1">
                        <span
                          className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-px text-[10px] font-bold whitespace-nowrap tabular-nums ${
                            pendingM > 0
                              ? 'border-sky-500/35 bg-sky-500/12 text-sky-200'
                              : pendingM < 0
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                                : 'border-line bg-slate-400/7 text-slate-300'
                          }`}
                        >
                          정산 예정{' '}
                          {formatSignedEuroM(pendingM)}
                        </span>
                        <InfoHelpButton
                          title={`이번 시즌 구단 경영 (${logs.length}건)`}
                          align="right"
                          size="xs"
                          guideTab="legacy"
                          guideSection="guide-legacy-dynasty"
                          items={[
                            '지금 쓸 돈에는 들어오지 않습니다. 시즌이 끝난 뒤 오프시즌 정산에서 더하고 뺍니다.',
                            ...logs.map(
                              (l) => `${l.round}R · ${l.eventTitle}: ${l.summary}`,
                            ),
                          ]}
                        />
                      </span>
                    );
                  })()}
              </div>
            </div>
          </div>

          <div
            className={`grid shrink-0 divide-x divide-line overflow-hidden rounded-lg border border-line bg-canvas tabular-nums ${
              ucl.isDirectR16 ? 'grid-cols-2' : 'grid-cols-3'
            }`}
          >
            {!ucl.isDirectR16 && (
              <button
                type="button"
                onClick={() => setLpStandingsModalOpen(true)}
                title="36팀 순위표"
                className="flex min-w-0 flex-col items-center justify-center px-3 py-2.5 text-center sm:min-w-[116px] sm:px-4 hover:bg-sky-500/10 transition-colors duration-150 cursor-pointer"
              >
                <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                  리그 페이즈 ↗
                </div>
                <div className="mt-0.5 font-mono text-xs sm:text-sm font-black text-sky-300 whitespace-nowrap">
                  {ucl.leaguePhaseRound > 0
                    ? `${ucl.userLeaguePhaseRank ?? userUclRank}위/36`
                    : '순위표'}
                </div>
              </button>
            )}
            <div className="flex min-w-0 flex-col items-center justify-center px-3 py-2.5 text-center sm:min-w-[116px] sm:px-4">
              <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                성적
              </div>
              <div className="mt-0.5 max-w-full break-keep text-xs leading-tight sm:text-sm font-black text-amber-300">
                {getUserUclResultLabel(ucl, USER_CLUB_ID)}
              </div>
            </div>
            <div className="flex min-w-0 flex-col items-center justify-center px-3 py-2.5 text-center sm:min-w-[116px] sm:px-4">
              <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                선발 OVR · 케미
              </div>
              <div className="mt-0.5 font-mono text-xs sm:text-sm font-black text-emerald-300 whitespace-nowrap">
                {formatDecimal1(starterAverageOvr(state.starters))} · {chemistry.total}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Unified Navigation Tabs (includes Always-On FA, News & Community, Trophy Cabinet) */}
        {(() => {
          const activePremonitionCount = Object.keys(
            season.awakeningPremonitions ?? {},
          ).length;
          const unreadNewsCount = season.newsFeed?.unreadCount ?? 0;
          const showNewsTab = !state.storyMode;
          const showClubhouseTab = !state.storyMode;
          const clubhouseEncourageReady =
            showClubhouseTab &&
            canEncourageThisRound(
              season.clubhouseState,
              getClubhouseEffectiveRound(state),
            );
          const uclNavTabs: { id: UclTab; label: string }[] =
            ucl.isDirectR16
              ? [
                  { id: 'match', label: '경기' },
                  { id: 'bracket', label: '대진표' },
                  { id: 'stats', label: '개인 기록' },
                  { id: 'squad', label: '스쿼드' },
                  ...(showClubhouseTab
                    ? [{ id: 'clubhouse' as const, label: '클럽하우스' }]
                    : []),
                ]
              : [
                  { id: 'match', label: '경기' },
                  { id: 'standings', label: '리그 순위' },
                  { id: 'bracket', label: '대진표' },
                  { id: 'stats', label: '개인 기록' },
                  { id: 'squad', label: '스쿼드' },
                  ...(showClubhouseTab
                    ? [{ id: 'clubhouse' as const, label: '클럽하우스' }]
                    : []),
                ];
          const gridColsCls = ucl.isDirectR16
            ? showClubhouseTab
              ? 'grid-cols-5'
              : 'grid-cols-4'
            : showClubhouseTab
              ? 'grid-cols-6'
              : 'grid-cols-5';
          return (
            <div className="mt-3.5 space-y-2.5">
              <div
                className={`grid border-b border-line ${gridColsCls}`}
              >
                {uclNavTabs.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`-mb-px inline-flex items-center justify-center gap-0.5 sm:gap-1 border-b-2 px-0.5 sm:px-2 py-2.5 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 ${
                      tab === id
                        ? 'border-sky-400 text-white'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {/* v12.88 the same short tab label the season hub uses on a phone (클럽하우스 was cut to 클럽…) */}
                    {id === 'clubhouse' ? (
                      <>
                        <span className="truncate sm:hidden">클럽</span>
                        <span className="truncate max-sm:hidden">{label}</span>
                      </>
                    ) : (
                      <span className="truncate">{label}</span>
                    )}
                    {id === 'squad' && activePremonitionCount > 0 && (
                      <span className="rounded border border-violet-400/60 bg-violet-500/25 px-1 py-px text-[10px] font-black text-violet-100 leading-none shrink-0">
                        ⚡
                      </span>
                    )}
                    {id === 'squad' && hasAcademyBreakthrough && (
                      <span className="rounded bg-amber-400/25 border border-amber-400/45 px-1 py-px text-[10px] font-black text-amber-200 leading-none shrink-0">
                        ★
                      </span>
                    )}
                    {id === 'clubhouse' && clubhouseEncourageReady && (
                      <span className="rounded bg-emerald-500/25 border border-emerald-400/50 px-1 py-px text-[10px] font-black text-emerald-200 leading-none shrink-0">
                        !
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {(() => {
                const latestUclOddsSnap =
                  uclOddsHistories.uclTitleOddsHistory[
                    uclOddsHistories.uclTitleOddsHistory.length - 1
                  ];
                const myUclOddsEntry = latestUclOddsSnap?.entries.find((e) => e.isUser);
                return (
                  <div
                    className={`grid gap-1.5 ${
                      showNewsTab ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-3'
                    }`}
                  >
                    {showNewsTab && (
                      <PhoneButton
                        className="col-span-2 sm:col-span-1"
                        disabled={autoPopupMode !== null || activeBlockingModal !== null}
                        onOpen={() => setPhoneTarget({ tab: 'messages' })}
                      />
                    )}
                    {showNewsTab && (
                      <button
                        id="ucl-news-feed-btn"
                        type="button"
                        onClick={() => setNewsModalOpen(true)}
                        title="뉴스 · 이적 소문 · 커뮤니티 반응"
                        className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11.5px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 ${
                          unreadNewsCount > 0
                            ? 'border-sky-400/60 bg-sky-500/12 text-sky-100 hover:bg-sky-500/18'
                            : 'border-sky-500/30 text-sky-200 hover:bg-sky-500/10 hover:text-sky-100'
                        }`}
                      >
                        <Newspaper className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        <span className="truncate">뉴스 · 커뮤</span>
                        {unreadNewsCount > 0 && (
                          <span className="inline-flex items-center rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-px font-mono text-[10px] font-bold text-rose-200 leading-tight shrink-0">
                            N{unreadNewsCount}
                          </span>
                        )}
                      </button>
                    )}

                    <button
                      id="ucl-live-odds-btn"
                      type="button"
                      onClick={() => setUclOddsOpen(true)}
                      title={`라운드별 우승 · ${oddsAwardName} 배당`}
                      className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-sky-400/45 bg-sky-500/[0.10] px-2.5 py-2 text-[11.5px] sm:text-xs font-bold text-sky-100 transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 tabular-nums hover:bg-sky-500/20 ${
                        showNewsTab ? '' : 'col-span-2 sm:col-span-1'
                      }`}
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span className="truncate">실시간 배당</span>
                      {myUclOddsEntry && (
                        <span
                          className={`rounded border px-1 py-px font-mono text-[10px] font-bold leading-tight shrink-0 ${
                            myUclOddsEntry.isEliminated
                              ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                              : 'border-sky-300/45 bg-sky-400/15 text-sky-200 max-sm:hidden'
                          }`}
                        >
                          {myUclOddsEntry.isEliminated
                            ? '탈락'
                            : formatOddsMultiplier(myUclOddsEntry.decimalOdds)}
                        </span>
                      )}
                    </button>

                    <button
                      id="ucl-always-fa-btn"
                      type="button"
                      onClick={() => setAlwaysFaOpen(true)}
                      title={`자유계약(FA) 시장 · 시즌당 ${MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}명까지`}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/[0.08] px-2.5 py-2 text-[11.5px] sm:text-xs font-bold text-emerald-200 transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 tabular-nums hover:bg-emerald-500/18 hover:text-emerald-100"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">FA 영입</span>
                      <span className="rounded border border-emerald-400/40 bg-emerald-500/18 px-1 py-px font-display text-[10px] font-black text-emerald-200 leading-tight shrink-0">
                        {faSigningsRemaining}/{MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}
                      </span>
                    </button>

                    <button
                      id="ucl-trophy-cabinet-btn"
                      type="button"
                      onClick={handleOpenTrophyCabinet}
                      title="트로피함 열기"
                      className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11.5px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 tabular-nums ${
                        hasNewTrophies
                          ? 'border-amber-300/80 bg-amber-500/20 text-amber-100 hover:bg-amber-500/25'
                          : 'border-amber-400/60 bg-amber-500/12 text-amber-100 hover:bg-amber-500/18'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">트로피함</span>
                      <span className="rounded border border-amber-300/50 bg-amber-400/15 px-1.5 py-px font-mono text-[10px] font-bold text-amber-200 leading-tight shrink-0">
                        {liveTrophyItems.length}
                      </span>
                      {hasNewTrophies && (
                        <>
                          <span className="rounded bg-amber-400 px-1.5 py-px text-[10px] font-black text-slate-950 leading-tight shrink-0 max-sm:hidden">
                            NEW
                          </span>
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shrink-0 sm:hidden" aria-label="새 트로피" />
                        </>
                      )}
                    </button>
                  </div>
                );
              })()}
            </div>
          );
        })()}
      </div>

      {/* Unified Centered UCL Auto-Advance Popup Modal (Shared Design + PK Visual + Solo Pause/Takeover + Boundary Confirmation) */}
      {uclAutoPopupVisible &&
        activePopupCast &&
        (() => {
          const isKoBoundarySettled =
            (autoPopupMode === 'ko_user' && Boolean(settledCastHold)) ||
            (autoPopupMode === 'ko_spectate' && spectateSettled);
          const isLpCompletedSettled =
            autoPopupMode === 'lp' &&
            Boolean(settledCastHold) &&
            ucl.leaguePhaseRound >= 8;

          const canDirectTakeoverNow = Boolean(
            !userEliminated &&
              autoPopupMode !== 'ko_spectate' &&
              (!settledCastHold || canPlayNextUserLpMatch || canPlayNextUserKoMatch),
          );

          const lpCountdownLabel =
            autoPopupMode === 'lp' && lpNextRoundRemainingMs !== null
              ? liveAutoUserPaused
                ? '다음 라운드 일시정지'
                : `다음 라운드 ${Math.ceil(lpNextRoundRemainingMs / 1000)}초`
              : null;

          // Build compact footer slot inside the modal panel
          let popupFooter: React.ReactNode = null;

          if (autoPopupMode === 'lp') {
            const uRow = ucl.standings.find((r) => r.teamId === USER_CLUB_ID);
            const rank = ucl.userLeaguePhaseRank ?? userUclRank;
            // v12.88 before the first round is in, the table order is only the draw order
            const lpPopupNotStarted = ucl.standings.every((r) => r.played === 0);
            const zoneCls =
              rank <= 8
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : rank <= 24
                  ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300';
            const zoneText =
              rank <= 8 ? '16강 직행권' : rank <= 24 ? '플레이오프권' : '탈락권';

            const showLpIntermission = Boolean(
              lpNextRoundRemainingMs !== null &&
                !isLpCompletedSettled &&
                nextLeaguePhaseFixture,
            );
            const nextLpOppId = nextLeaguePhaseFixture
              ? nextLeaguePhaseFixture.homeTeamId === USER_CLUB_ID
                ? nextLeaguePhaseFixture.awayTeamId
                : nextLeaguePhaseFixture.homeTeamId
              : null;
            const nextLpOpp = nextLpOppId ? (clubsById[nextLpOppId] ?? null) : null;
            const nextLpOppOvr = nextLpOpp
              ? Math.round((nextLpOpp.att + nextLpOpp.mid + nextLpOpp.def) / 3)
              : 0;
            const nextLpIsHome =
              nextLeaguePhaseFixture?.homeTeamId === USER_CLUB_ID;
            const nextLpRoundNo = ucl.leaguePhaseRound + 1;
            const lpIntermissionPct =
              lpNextRoundRemainingMs !== null
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      ((LP_NEXT_ROUND_COUNTDOWN_MS - lpNextRoundRemainingMs) /
                        LP_NEXT_ROUND_COUNTDOWN_MS) *
                        100,
                    ),
                  )
                : 0;

            popupFooter = (
              <div className="border-t border-sky-500/30 bg-canvas px-3.5 py-2.5 sm:px-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-500 whitespace-nowrap">
                      리그 페이즈 {ucl.leaguePhaseRound}/8R
                    </span>
                    {lpPopupNotStarted ? (
                      <span className="rounded border border-slate-600/50 bg-slate-800/60 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 whitespace-nowrap">
                        개막 전
                      </span>
                    ) : (
                      <>
                        <span className="font-mono font-black text-white">
                          {rank}위 / 36팀
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${zoneCls}`}>
                          {zoneText}
                        </span>
                      </>
                    )}
                  </div>
                  {uRow && !lpPopupNotStarted && (
                    <span className="font-mono text-[11px] font-semibold text-sky-200">
                      {uRow.points}점 ({uRow.won}승 {uRow.drawn}무 {uRow.lost}패 · 득실{'\u00A0'}
                      {uRow.goalDifference >= 0 ? `+${uRow.goalDifference}` : uRow.goalDifference})
                    </span>
                  )}
                </div>

                {showLpIntermission && nextLpOpp && lpNextRoundRemainingMs !== null && (
                  <div
                    id="solo-ucl-lp-intermission-card"
                    className={`rounded-lg border px-3 py-2.5 space-y-2 ${
                      nextLpOppOvr >= 84
                        ? 'border-amber-400/45 bg-ucl'
                        : 'border-sky-500/35 bg-ucl'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold">
                        <Loader2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            liveAutoUserPaused
                              ? 'text-amber-300'
                              : 'text-sky-300 animate-spin'
                          }`}
                        />
                        <span
                          className={`break-keep ${
                            liveAutoUserPaused ? 'text-amber-200' : 'text-sky-200'
                          }`}
                        >
                          {liveAutoUserPaused
                            ? `${nextLpRoundNo}R 대기 · 일시정지`
                            : `${nextLpRoundNo}R 준비 중`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="hud-chip border-sky-400/40 bg-sky-500/15 font-mono text-[11px] text-sky-200">
                          {Math.ceil(lpNextRoundRemainingMs / 1000)}초
                        </span>
                        <button
                          id="solo-ucl-lp-start-now-btn"
                          type="button"
                          onClick={() => {
                            setLiveAutoUserPaused(false);
                            setLpNextRoundRemainingMs(0);
                          }}
                          className="btn-ghost min-h-9 border-emerald-400/45 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/10 touch-manipulation"
                        >
                          <FastForward className="h-3 w-3" />
                          바로 시작
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-canvas px-2.5 py-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <JerseySvg
                          primaryColor={nextLpOpp.primaryColor}
                          secondaryColor={nextLpOpp.secondaryColor}
                          pattern={nextLpOpp.pattern}
                          size={22}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-white">
                            <span className="text-[10px] font-bold text-sky-300">
                              {nextLpRoundNo}R
                            </span>
                            <span className="truncate">
                              {nextLpOpp.name}
                            </span>
                            <span className="hud-chip text-[10px]">
                              {nextLpIsHome ? '홈' : '원정'}
                            </span>
                            {nextLpOppOvr >= 84 && (
                              <span className="whitespace-nowrap rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-px text-[10px] font-bold text-amber-200">
                                강팀
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-medium text-slate-400 tabular-nums">
                            {formatFormationShort(nextLpOpp.formation)} ·{' '}
                            {TACTICS[nextLpOpp.defaultTactic].shortName} · OVR{' '}
                            {nextLpOppOvr}
                          </div>
                        </div>
                      </div>

                      {lpTacticEditedRound === nextLpRoundNo && (
                        <span className="hud-chip border-emerald-400/45 bg-emerald-500/15 text-emerald-200">
                          ✓ 전술 바꿈
                        </span>
                      )}
                    </div>

                    {/* Quick 5-tactic switch directly inside the 3s UCL intermission */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-slate-400">
                        <span className="whitespace-nowrap text-slate-300">
                          즉시 전술 변경
                        </span>
                        <span className="truncate text-sky-300">
                          {TACTICS[activeTactic].shortName}
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {TACTIC_LIST.map((t) => {
                          const isCur = activeTactic === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setNextMatchTactic(
                                  t.id === season.defaultTactic ? null : t.id,
                                );
                                setLpTacticEditedRound(nextLpRoundNo);
                                setLpNextRoundRemainingMs((prev) =>
                                  prev === null
                                    ? LP_NEXT_ROUND_COUNTDOWN_MS
                                    : Math.max(prev, 2200),
                                );
                              }}
                              className={`min-h-9 rounded-md border px-1 py-1 text-[11px] font-bold transition-colors duration-150 cursor-pointer touch-manipulation truncate ${
                                isCur
                                  ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                                  : 'border-line text-slate-300 hover:border-sky-400/45 hover:bg-hover hover:text-white'
                              }`}
                            >
                              {t.shortName}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Smooth 3-second loading bar */}
                    <div className="h-1 w-full overflow-hidden rounded-full bg-hover">
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ease-linear ${
                          liveAutoUserPaused
                            ? 'bg-amber-400'
                            : 'bg-sky-400'
                        }`}
                        style={{ width: `${lpIntermissionPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {isLpCompletedSettled && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-line">
                    <button
                      type="button"
                      onClick={() => {
                        setLpStandingsModalOpen(false);
                        stopUclLiveAuto();
                      }}
                      className="btn-ghost min-h-9 px-3.5 py-2 text-xs touch-manipulation"
                    >
                      대시보드로
                    </button>
                    <button
                      id="solo-ucl-lp-done-standings-btn"
                      type="button"
                      onClick={() => {
                        stopUclLiveAuto();
                        setLpStandingsModalOpen(true);
                      }}
                      className="btn-primary min-h-9 px-4 py-2 text-xs touch-manipulation"
                    >
                      36팀 순위표
                    </button>
                  </div>
                )}
              </div>
            );
          } else if (isKoBoundarySettled) {
            const playedStage: UclPhaseStage =
              settledCastHold?.playedStage ??
              spectateCast?.prevSnap.stage ??
              ucl.stage;
            const playedLeg: 1 | 2 =
              settledCastHold?.playedLeg ??
              spectateCast?.prevSnap.knockoutLeg ??
              1;
            const matchedTie =
              settledCastHold?.tieId && isUclKoStage(playedStage)
                ? (ucl.ties[playedStage]?.find(
                    (t) => t.id === settledCastHold.tieId,
                  ) ?? null)
                : null;
            const userInTie = Boolean(
              matchedTie &&
                (matchedTie.teamAId === USER_CLUB_ID ||
                  matchedTie.teamBId === USER_CLUB_ID),
            );
            const userIsA = matchedTie?.teamAId === USER_CLUB_ID;
            const userAgg = matchedTie
              ? userIsA
                ? matchedTie.aggTeamA
                : matchedTie.aggTeamB
              : 0;
            const oppAgg = matchedTie
              ? userIsA
                ? matchedTie.aggTeamB
                : matchedTie.aggTeamA
              : 0;
            const nextStepLabel = ucl.completed
              ? '결승 종료'
              : ucl.stage === 'final'
                ? '결승'
                : isUclKoStage(ucl.stage)
                  ? `${UCL_STAGE_LABELS[ucl.stage]} ${ucl.knockoutLeg}차전`
                  : UCL_STAGE_LABELS[ucl.stage];
            const nextOppClub = (() => {
              if (!nextKnockoutInfo) return null;
              const oppId =
                nextKnockoutInfo.tie.teamAId === USER_CLUB_ID
                  ? nextKnockoutInfo.tie.teamBId
                  : nextKnockoutInfo.tie.teamAId;
              return clubsById[oppId] ?? null;
            })();
            const isPlayoffByeWaiting = Boolean(
              !userEliminated &&
                !ucl.completed &&
                ucl.stage === 'playoff' &&
                !nextKnockoutInfo,
            );

            let boundaryBadgeText = `${UCL_STAGE_LABELS[playedStage]} ${
              playedStage === 'final' ? '종료' : `${playedLeg}차전 종료`
            }`;
            let boundaryBadgeCls =
              'border-sky-400/40 bg-sky-500/12 text-sky-200';
            if (ucl.completed) {
              boundaryBadgeText = userWonUcl
                ? 'UCL 우승'
                : championClub
                  ? `우승 ${championClub.name}`
                  : '결승 종료';
              boundaryBadgeCls = userWonUcl
                ? 'border-amber-400/50 bg-amber-500/10 text-amber-200'
                : 'border-line-strong bg-slate-400/7 text-slate-200';
            } else if (userInTie && matchedTie) {
              if (matchedTie.winnerId === USER_CLUB_ID) {
                boundaryBadgeText = `다음 라운드 진출 · 합산 ${userAgg}:${oppAgg}`;
                boundaryBadgeCls =
                  'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
              } else if (matchedTie.winnerId) {
                boundaryBadgeText = `탈락 · 합산 ${userAgg}:${oppAgg}`;
                boundaryBadgeCls =
                  'border-rose-500/40 bg-rose-500/10 text-rose-300';
              } else {
                const diff = userAgg - oppAgg;
                boundaryBadgeText =
                  diff > 0
                    ? `1차전 종료 · 합산 ${userAgg}:${oppAgg} · ${diff}골 앞섬`
                    : diff < 0
                      ? `1차전 종료 · 합산 ${userAgg}:${oppAgg} · ${-diff}골 뒤짐`
                      : `1차전 종료 · 합산 ${userAgg}:${oppAgg} · 동점`;
              }
            }

            popupFooter = (
              <div
                id="solo-ucl-ko-boundary-bar"
                className="border-t border-sky-500/30 bg-canvas px-3.5 py-3 sm:px-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold tabular-nums break-keep ${boundaryBadgeCls}`}
                  >
                    {boundaryBadgeText}
                  </span>
                  {!ucl.completed && (
                    <span className="text-[11px] font-medium text-slate-400 break-keep">
                      다음: <strong className="font-bold text-sky-200">{nextStepLabel}</strong>
                      {nextOppClub ? ` · vs ${nextOppClub.name}` : ''}
                    </span>
                  )}
                </div>

                {ucl.completed ? (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      id="solo-ucl-ko-finish-btn"
                      type="button"
                      onClick={stopUclLiveAuto}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      결과 보기
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      id="solo-ucl-ko-pause-dashboard-btn"
                      type="button"
                      onClick={stopUclLiveAuto}
                      className="btn-ghost min-h-9 px-3.5 py-2 text-xs touch-manipulation"
                    >
                      {userEliminated
                        ? '대시보드로'
                        : '멈추고 전술 손보기'}
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {!userEliminated && nextKnockoutInfo && (
                        <button
                          id="solo-ucl-ko-direct-2d-btn"
                          type="button"
                          onClick={() => {
                            dismissUclMilestone(true);
                            stopUclLiveAuto();
                            handleEnterUcl2DMatch();
                          }}
                          className={
                            isCurrentUclMandatory2D
                              ? 'btn-primary min-h-9 px-4 py-2 text-xs touch-manipulation'
                              : 'btn-ghost min-h-9 border-emerald-400/45 px-3.5 py-2 text-xs text-emerald-200 hover:bg-emerald-500/10 touch-manipulation'
                          }
                        >
                          <Tv className="h-3.5 w-3.5" />
                          {isCurrentUclMandatory2D
                            ? '빅매치 · 2D 중계 입장'
                            : '2D 중계로 치르기'}
                        </button>
                      )}

                      {userEliminated && (
                        <button
                          id="solo-ucl-ko-skip-to-final-btn"
                          type="button"
                          onClick={() => {
                            stopUclLiveAuto();
                            simulateUclToEnd();
                          }}
                          className="btn-ghost min-h-9 border-sky-400/40 px-3.5 py-2 text-xs text-sky-200 hover:bg-sky-500/10 touch-manipulation"
                        >
                          <FastForward className="h-3.5 w-3.5" />
                          결승까지 스킵
                        </button>
                      )}

                      {isPlayoffByeWaiting && (
                        <button
                          id="solo-ucl-ko-bye-skip-btn"
                          type="button"
                          onClick={() => {
                            stopUclLiveAuto();
                            simulateUclPlayoffBye();
                          }}
                          className="btn-ghost min-h-9 border-sky-400/40 px-3.5 py-2 text-xs text-sky-200 hover:bg-sky-500/10 touch-manipulation"
                        >
                          <FastForward className="h-3.5 w-3.5" />
                          플레이오프 스킵
                        </button>
                      )}

                      {!isCurrentUclMandatory2D && (
                        <button
                          id="solo-ucl-ko-continue-btn"
                          type="button"
                          onClick={() => {
                            dismissUclMilestone(true);
                            startKoAutoSimSingleLeg();
                          }}
                          className="btn-primary min-h-9 px-4 py-2 text-xs touch-manipulation"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {userEliminated || isPlayoffByeWaiting
                            ? `이어서 관전 (${nextStepLabel})`
                            : `계속 (${nextStepLabel})`}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          const bracketTiesForCast =
            autoPopupMode === 'ko_spectate' && spectateCast
              ? Object.values(spectateCast.prevSnap.ties).flat()
              : Object.values(ucl.ties).flat();

          const isActiveCastAlreadySettled = Boolean(
            (autoPopupMode === 'ko_spectate' && spectateSettled) ||
              (autoPopupMode !== 'ko_spectate' &&
                !streamCast &&
                settledCastHold !== null &&
                activePopupCast.key === settledCastHold.cast.key),
          );

          return (
            <UclMulticastPopupBoard
              cast={activePopupCast}
              clubsById={clubsById}
              myClubId={USER_CLUB_ID}
              backdropZClass="z-[60]"
              boardId="solo-ucl-multicast-board"
              squads={shootoutSquads}
              bracketTies={bracketTiesForCast}
              onLiveOverlays={handleCastLiveOverlays}
              onSettled={handleCastSettled}
              initiallySettled={isActiveCastAlreadySettled}
              soloControls={{
                paused: liveAutoUserPaused,
                onTogglePause: () => setLiveAutoUserPaused((p) => !p),
                speedMs: liveAutoDurationMs,
                onChangeSpeedMs: setLiveAutoDurationMs,
                onStopAndDirectPlay: canDirectTakeoverNow
                  ? handleStopAndDirectPlay
                  : undefined,
                directPlayLabel: settledCastHold
                  ? '다음 경기 2D로'
                  : '2D로 이어서',
                onStopToDashboard: stopUclLiveAuto,
                stopLabel:
                  userEliminated || autoPopupMode === 'ko_spectate'
                    ? '자동진행 멈추기'
                    : '전술실로',
                onQuickSkip:
                  autoPopupMode === 'lp' && !isLpCompletedSettled
                    ? handleQuickSkipFromLpPopup
                    : undefined,
                quickSkipLabel: '남은 라운드 스킵',
                statusPill: lpCountdownLabel,
                hidePlaybackControls: isKoBoundarySettled || isLpCompletedSettled,
              }}
              footerSlot={popupFooter}
            />
          );
        })()}

      {/* UCL Match & Knockout Aggregate Result Popup Modal (1-Match Skip) */}
      {activeBlockingModal === 'ucl_skip_result' &&
        season.userUclMatchHistory.length > 0 &&
        (() => {
          const lastMatch =
            season.userUclMatchHistory[season.userUclMatchHistory.length - 1];
          const coachVariedFrom =
            season.lastUserMatch?.fixtureId === lastMatch.fixtureId
              ? season.lastUserMatch.coachVariedFrom
              : undefined;
          const homeClub = clubsById[lastMatch.homeTeamId];
          const awayClub = clubsById[lastMatch.awayTeamId];
          const isUserHome = lastMatch.homeTeamId === USER_CLUB_ID;
          const userGoals = isUserHome
            ? lastMatch.homeGoals
            : lastMatch.awayGoals;
          const oppGoals = isUserHome
            ? lastMatch.awayGoals
            : lastMatch.homeGoals;
          const pk = lastMatch.extraTime?.penalties;
          const userWonPk = pk
            ? (isUserHome && pk.winnerTeamId === lastMatch.homeTeamId) ||
              (!isUserHome && pk.winnerTeamId === lastMatch.awayTeamId)
            : false;

          // Match against all knockout ties to surface 1st-leg & Aggregate (AGG) status
          const allTies: UclKnockoutTie[] = Object.values(ucl.ties).flat();
          const matchedTie =
            allTies.find(
              (t) =>
                t.leg1?.fixtureId === lastMatch.fixtureId ||
                t.leg2?.fixtureId === lastMatch.fixtureId,
            ) ?? null;

          const isLeg1OfTwoLeg = Boolean(
            matchedTie &&
              matchedTie.stage !== 'final' &&
              matchedTie.leg1?.fixtureId === lastMatch.fixtureId &&
              !matchedTie.leg2,
          );
          const isLeg2OfTwoLeg = Boolean(
            matchedTie &&
              matchedTie.stage !== 'final' &&
              matchedTie.leg2?.fixtureId === lastMatch.fixtureId,
          );

          // A decided second leg reads as the tie does (1-1 on the night can still be the way out)
          const tieWon =
            isLeg2OfTwoLeg && matchedTie?.winnerId
              ? matchedTie.winnerId === USER_CLUB_ID
              : null;

          const outcome =
            tieWon !== null
              ? {
                  label: secondLegResultLabel(tieWon, Boolean(pk)),
                  badgeCls: tieWon
                    ? 'border border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                    : 'border border-rose-500/45 bg-rose-500/15 text-rose-300',
                  ringCls: tieWon ? 'border-emerald-500/35' : 'border-rose-500/35',
                }
            : userGoals > oppGoals || (pk && userWonPk)
              ? {
                  label: pk ? '승리 (PK)' : '승리',
                  badgeCls: 'border border-emerald-500/45 bg-emerald-500/15 text-emerald-300',
                  ringCls: 'border-emerald-500/35',
                }
              : userGoals < oppGoals || (pk && !userWonPk)
                ? {
                    label: pk ? '패배 (PK)' : '패배',
                    badgeCls: 'border border-rose-500/45 bg-rose-500/15 text-rose-300',
                    ringCls: 'border-rose-500/35',
                  }
                : {
                    label: '무승부',
                    badgeCls: 'border border-line-strong bg-slate-400/10 text-slate-200',
                    ringCls: 'border-sky-500/35',
                  };

          // Tie aggregate verdict (for knockout ties)
          const tieVerdict = (() => {
            if (!matchedTie) return null;
            const userIsA = matchedTie.teamAId === USER_CLUB_ID;
            const userAgg = userIsA ? matchedTie.aggTeamA : matchedTie.aggTeamB;
            const oppAgg = userIsA ? matchedTie.aggTeamB : matchedTie.aggTeamA;
            if (matchedTie.winnerId === USER_CLUB_ID) {
              return {
                label:
                  matchedTie.stage === 'final'
                    ? 'UCL 우승'
                    : '다음 라운드 진출',
                cls:
                  matchedTie.stage === 'final'
                    ? 'border-amber-400/50 bg-amber-500/10 text-amber-200'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
              };
            }
            if (matchedTie.winnerId && matchedTie.winnerId !== USER_CLUB_ID) {
              return {
                label:
                  matchedTie.stage === 'final'
                    ? '준우승'
                    : '탈락',
                cls: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
              };
            }
            const diff = userAgg - oppAgg;
            return {
              label:
                diff > 0
                  ? `2차전 남음 · ${diff}골 앞섬`
                  : diff < 0
                    ? `2차전 남음 · ${-diff}골 뒤짐`
                    : '2차전 남음 · 동점',
              cls:
                diff > 0
                  ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                  : diff < 0
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                    : 'border-line bg-slate-400/7 text-slate-300',
            };
          })();

          const goalEvents = lastMatch.events
            .filter((e) => e.type === 'goal');

          return (
            <div
              key={`ucl-skip-${lastMatch.fixtureId}`}
              id="ucl-skip-result-modal"
              className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
            >
              <ModalBodyLock />
              <div
                className={`modal-panel flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden ${outcome.ringCls}`}
              >
                {/* Modal Header */}
                <div className="modal-header shrink-0 border-b-sky-500/30 bg-ucl">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h3 className="modal-title modal-title--sky">
                      {currentStageLabel(lastMatch.competitionLabel ?? `UCL ${lastMatch.round}R`)}
                    </h3>
                    <span
                      className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-bold ${outcome.badgeCls}`}
                    >
                      {outcome.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSkipResultModalOpen(false)}
                    className="modal-close"
                    aria-label="닫기"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4">
                  {blockingModalFlags.resultInterrupted && (
                    <p className="text-center text-[11px] text-slate-400 break-keep">{CUT_OFF_MATCH_NOTE}</p>
                  )}
                  {/* Single-Match Scoreboard */}
                  <div className="grid grid-cols-3 items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-4 text-center">
                    <div className="flex flex-col items-center gap-1.5 min-w-0">
                      {homeClub && (
                        <JerseySvg
                          primaryColor={homeClub.primaryColor}
                          secondaryColor={homeClub.secondaryColor}
                          pattern={homeClub.pattern}
                          label={homeClub.shortName}
                          size={42}
                        />
                      )}
                      <span
                        className={`max-w-full break-keep text-xs leading-tight sm:text-sm font-extrabold ${
                          isUserHome ? 'text-emerald-300' : 'text-white'
                        }`}
                      >
                        {homeClub?.name ?? lastMatch.homeTeamId}
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <div className="font-display text-3xl sm:text-4xl font-black text-amber-300 tabular-nums whitespace-nowrap">
                        {lastMatch.homeGoals} <span className="text-slate-600">:</span>{' '}
                        {lastMatch.awayGoals}
                      </div>
                      {pk && (
                        <span className="whitespace-nowrap rounded bg-purple-500/15 border border-purple-400/40 px-2 py-0.5 text-[11px] font-bold text-purple-200 tabular-nums">
                          승부차기 {pk.homePenGoals}:{pk.awayPenGoals}
                        </span>
                      )}
                      {lastMatch.extraTime && !pk && (
                        <span className="hud-chip border-amber-500/35 bg-amber-500/10 text-amber-300">
                          연장전 종료
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col items-center gap-1.5 min-w-0">
                      {awayClub && (
                        <JerseySvg
                          primaryColor={awayClub.primaryColor}
                          secondaryColor={awayClub.secondaryColor}
                          pattern={awayClub.pattern}
                          label={awayClub.shortName}
                          size={42}
                        />
                      )}
                      <span
                        className={`max-w-full break-keep text-xs leading-tight sm:text-sm font-extrabold ${
                          !isUserHome ? 'text-emerald-300' : 'text-white'
                        }`}
                      >
                        {awayClub?.name ?? lastMatch.awayTeamId}
                      </span>
                    </div>
                  </div>

                  {pk && (
                    <PenaltyShootoutVisual
                      title="UCL 승부차기"
                      homeClub={homeClub}
                      awayClub={awayClub}
                      homeTeamId={lastMatch.homeTeamId}
                      awayTeamId={lastMatch.awayTeamId}
                      homeScore={pk.homePenGoals}
                      awayScore={pk.awayPenGoals}
                      kicks={pk.kicks}
                      revealedCount={pk.kicks.length}
                      winnerId={pk.winnerTeamId}
                      myClubId={USER_CLUB_ID}
                      inProgress={false}
                      variant="compact"
                      squads={shootoutSquads}
                    />
                  )}

                  {/* Prominent Knockout 1st-Leg + Aggregate Score Box */}
                  {matchedTie && (isLeg1OfTwoLeg || isLeg2OfTwoLeg || matchedTie.stage === 'final') && (() => {
                    const clubA = clubsById[matchedTie.teamAId];
                    const clubB = clubsById[matchedTie.teamBId];
                    const leg1 = matchedTie.leg1;
                    return (
                      <div className="rounded-lg border border-sky-500/35 bg-ucl p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-sky-200 break-keep">
                            {UCL_STAGE_LABELS[matchedTie.stage]}
                            {matchedTie.stage === 'final'
                              ? ''
                              : isLeg2OfTwoLeg
                                ? ' 최종 합산'
                                : ' 1차전 종료'}
                          </span>
                          {tieVerdict && (
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-bold break-keep ${tieVerdict.cls}`}
                            >
                              {tieVerdict.label}
                            </span>
                          )}
                        </div>

                        {matchedTie.stage !== 'final' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs tabular-nums">
                            {leg1 && (
                              <div className="rounded-md bg-slate-400/5 px-3 py-2 flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                                  1차전 ({clubB?.shortName} 홈)
                                </span>
                                <span className="font-mono font-bold text-slate-200 whitespace-nowrap">
                                  {clubB?.shortName} {leg1.homeGoals} : {leg1.awayGoals}{' '}
                                  {clubA?.shortName}
                                </span>
                              </div>
                            )}
                            <div className="rounded-md bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-amber-200 whitespace-nowrap">
                                합산
                              </span>
                              <span className="font-mono text-sm font-black text-amber-300 whitespace-nowrap">
                                {clubA?.shortName} {matchedTie.aggTeamA} :{' '}
                                {matchedTie.aggTeamB} {clubB?.shortName}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {coachVariedFrom && (
                    <div className="rounded-md border border-sky-400/35 bg-sky-500/[0.08] px-2.5 py-1.5 text-[11px] font-bold text-sky-200 break-keep">
                      {coachVariationLine(
                        coachVariedFrom,
                        isUserHome ? lastMatch.homeTactic : lastMatch.awayTactic,
                      )}
                    </div>
                  )}

                  {/* Scorers */}
                  {goalEvents.length > 0 && (
                    <div className="rounded-lg border border-line bg-canvas px-3 py-2.5 space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500">
                        득점
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {goalEvents.map((g, i) => (
                          <span
                            key={`${g.minute}-${g.scorerName}-${i}`}
                            className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                              g.teamId === USER_CLUB_ID
                                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                                : 'border-line text-slate-300'
                            }`}
                          >
                            {g.scorerName} ({g.minute}&apos;)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Match Stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-lg border border-line bg-slate-400/14 text-center tabular-nums">
                    <div className="min-w-0 bg-canvas px-2 py-2">
                      <div className="text-[10px] text-slate-500">점유율</div>
                      <div className="text-xs font-extrabold text-white mt-0.5">
                        {lastMatch.homePossession}:{100 - lastMatch.homePossession}
                      </div>
                    </div>
                    <div className="min-w-0 bg-canvas px-2 py-2">
                      <div className="text-[10px] text-slate-500">슈팅(유효)</div>
                      <div className="text-xs font-extrabold text-white mt-0.5">
                        {lastMatch.homeShots}({lastMatch.homeShotsOnTarget}) :{' '}
                        {lastMatch.awayShots}({lastMatch.awayShotsOnTarget})
                      </div>
                    </div>
                    <div className="min-w-0 bg-canvas px-2 py-2">
                      <div className="text-[10px] text-slate-500">기대 득점 xG</div>
                      <div className="text-xs font-extrabold text-sky-300 mt-0.5">
                        {lastMatch.homeXg.toFixed(1)} : {lastMatch.awayXg.toFixed(1)}
                      </div>
                    </div>
                    <div className="min-w-0 bg-canvas px-2 py-2">
                      <div className="text-[10px] text-slate-500">MOM</div>
                      <div className="break-keep text-xs leading-tight font-extrabold text-amber-300 mt-0.5">
                        {lastMatch.momPlayerName}
                      </div>
                    </div>
                  </div>

                  {lastMatch.tacticsGrowthReport && (
                    <PostMatchTacticsReportCard report={lastMatch.tacticsGrowthReport} compact />
                  )}
                </div>

                {/* Modal Footer Actions */}
                <div className="modal-footer shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectedTie(matchedTie);
                      setInspectedMatch(lastMatch);
                    }}
                    className="btn-ghost min-h-9 border-sky-400/40 px-3.5 py-2 text-xs text-sky-200 hover:bg-sky-500/10"
                  >
                    상세 기록
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkipResultModalOpen(false)}
                    className="btn-primary min-h-9 px-4 py-2 text-xs"
                  >
                    {isLeg1OfTwoLeg ? '2차전 준비' : '확인'}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* TAB 1: MATCH & PROGRESSION */}
      {tab === 'match' && (() => {
        const isKnockoutStage = ucl.stage !== 'league_phase';
        const isLeg2Prep = Boolean(
          nextKnockoutInfo &&
            nextKnockoutInfo.tie.stage !== 'final' &&
            nextKnockoutInfo.isDecider,
        );
        const bracketUclDisplay =
          autoPopupMode === 'ko_spectate' && spectateCast && !spectateSettled
            ? {
                ...ucl,
                stage: spectateCast.prevSnap.stage,
                knockoutLeg: spectateCast.prevSnap.knockoutLeg,
                ties: spectateCast.prevSnap.ties,
                championTeamId: spectateCast.prevSnap.championTeamId,
              }
            : ucl;
        return (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div
            className={`${
              isKnockoutStage ? 'lg:col-span-12' : 'lg:col-span-8'
            } space-y-4`}
          >
            {showLpSummary && ucl.leaguePhaseRound >= 8 && !liveTickerPlaying && (() => {
              const finalRank = ucl.userLeaguePhaseRank ?? userUclRank;
              const uRow = ucl.standings.find((r) => r.teamId === USER_CLUB_ID);
              const badge =
                finalRank <= 8
                  ? { label: '16강 직행', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' }
                  : finalRank <= 24
                    ? { label: '16강 플레이오프 진출', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' }
                    : { label: '리그 페이즈 탈락', cls: 'bg-rose-500/10 text-rose-300 border-rose-500/40' };
              return (
                <div className="rounded-lg border border-sky-500/35 bg-ucl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-sky-300">
                        리그 페이즈 8경기 종료
                      </span>
                      <span className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-white tabular-nums break-keep">
                      <span className="text-sky-300">{finalRank}위 / 36팀</span>
                      {uRow ? ` · ${uRow.won}승 ${uRow.drawn}무 ${uRow.lost}패 (${uRow.points}점, 득실\u00A0${uRow.goalDifference >= 0 ? `+${uRow.goalDifference}` : uRow.goalDifference})` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLpStandingsModalOpen(true)}
                      className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
                    >
                      36팀 순위표
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('bracket')}
                      className="btn-ghost min-h-9 border-sky-400/40 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-500/10"
                    >
                      대진표
                    </button>
                    <button
                      type="button"
                      onClick={() => setLpSummaryDismissed(true)}
                      className="min-h-9 whitespace-nowrap px-2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      닫기
                    </button>
                  </div>
                </div>
              );
            })()}

            {ucl.completed ? (
              <div className="rounded-lg border border-amber-500/35 bg-panel p-5 sm:p-6 text-center space-y-4">
                <div className="flex justify-center">
                  <PixelTrophySvg variant="ucl" size={76} animate />
                </div>
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white break-keep">
                    {userWonUcl
                      ? `${state.userClub.name}, 챔피언스리그 우승`
                      : `${championClub?.name ?? '-'}, 챔피언스리그 우승`}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-400 break-keep">
                    내 팀{' '}
                    <strong className="text-sky-300">
                      {getUserUclResultLabel(ucl, USER_CLUB_ID)}
                    </strong>
                    {ucl.userLeaguePhaseRank &&
                      ` (리그 페이즈 ${ucl.userLeaguePhaseRank}위)`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUclOddsOpen(true)}
                    className="btn-ghost min-h-9 border-sky-400/45 px-4 py-2.5 text-xs text-sky-200 hover:bg-sky-500/12 whitespace-nowrap"
                  >
                    <TrendingUp className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    UCL · {oddsAwardName} 배당 기록
                  </button>
                  <button
                    type="button"
                    onClick={finishUclToSummary}
                    className="inline-flex max-w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 sm:px-6 py-3 text-xs sm:text-sm font-extrabold text-slate-950 hover:bg-amber-300 transition-colors duration-150 cursor-pointer break-keep"
                  >
                    시즌 결산 보기
                  </button>
                </div>
              </div>
            ) : isUserNextMatch && nextHome && nextAway ? (
              (() => {
                const isUserHomeUcl = nextHome.id === USER_CLUB_ID;
                const uclOpponent = isUserHomeUcl ? nextAway : nextHome;
                const uclOppEntry = teamEntryById[uclOpponent.id];
                const firstLegBanner =
                  nextKnockoutInfo &&
                  nextKnockoutInfo.aggHomeBeforeMatch !== undefined &&
                  nextKnockoutInfo.aggAwayBeforeMatch !== undefined
                    ? {
                        stageLabel: UCL_STAGE_LABELS[nextKnockoutInfo.tie.stage],
                        homeName: nextHome.shortName,
                        awayName: nextAway.shortName,
                        homeLeg1Goals: nextKnockoutInfo.aggHomeBeforeMatch,
                        awayLeg1Goals: nextKnockoutInfo.aggAwayBeforeMatch,
                        isUserHomeLeg2: isUserHomeUcl,
                        ...(nextKnockoutInfo.awayGoalsRule ? { awayGoalsRule: true } : {}),
                      }
                    : null;
                const isUclAutoSimLocked =
                  activeBlockingModal !== null ||
                  autoPopupMode !== null ||
                  lpFastSimOpen ||
                  liveTickerPlaying;
                return (
                  <div
                    aria-disabled={isUclAutoSimLocked}
                    className={
                      isUclAutoSimLocked
                        ? 'pointer-events-none select-none opacity-55 transition-opacity space-y-3'
                        : 'space-y-3'
                    }
                  >
                  {activeUclSpotlightStopNotice && (
                    <div
                      id="ucl-spotlight-skip-stop-banner"
                      role="status"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/55 bg-amber-950/35 px-3 py-2.5 text-xs font-bold text-amber-100"
                    >
                      <span className="min-w-0 flex-1 break-keep leading-snug">
                        {activeUclSpotlightStopNotice}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setUclSpotlightStopNotice(null);
                            stopUclLiveAuto();
                            handleEnterUcl2DMatch();
                          }}
                          disabled={isUclAutoSimLocked}
                          className="btn-primary whitespace-nowrap min-h-9 px-3 py-1 text-[11px]"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          2D 중계 입장
                        </button>
                        <button
                          type="button"
                          onClick={() => setUclSpotlightStopNotice(null)}
                          aria-label="안내 닫기"
                          className="btn-ghost min-h-9 min-w-9 px-2 py-1 text-slate-300"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                  <MatchDayTacticsRoom
                    opponent={uclOpponent}
                    opponentRoster={uclNextOppRoster}
                    opponentHistory={<OpponentHistoryLine opponent={uclOpponent} roster={uclNextOppRoster} />}
                    opponentSubtitle={
                      uclOppEntry
                        ? `Pot ${uclOppEntry.pot} · ${uclOppEntry.originLabel}`
                        : undefined
                    }
                    isHome={isUserHomeUcl}
                    neutralVenue={ucl.stage === 'final'}
                    locked={isUclAutoSimLocked}
                    headerBadge={
                      nextKnockoutInfo
                        ? nextKnockoutInfo.competitionLabel
                        : `UCL 리그 페이즈 ${ucl.leaguePhaseRound + 1}/8R`
                    }
                    headerAccent="ucl"
                    firstLegBanner={firstLegBanner}
                    activeTactic={activeTactic}
                    defaultTactic={season.defaultTactic}
                    formation={state.formation}
                    starters={state.starters}
                    bench={state.bench}
                    chemistry={chemistry}
                    managerTraitId={state.manager.traitId}
                    tacticalHistory={season.tacticalAdaptation?.history}
                    staffCoachId={season.staffCoach?.hiredCoachId ?? null}
                    conditionByPlayerId={season.playerConditions}
                    missionHighlightPlayerIds={
                      state.storyMode?.missionKeyPlayerIds?.length
                        ? new Set(state.storyMode.missionKeyPlayerIds)
                        : undefined
                    }
                    playerTactics={state.playerTactics}
                    roleFamiliarity={season.roleFamiliarity}
                    focusedPlayerIds={season.focusedDevelopmentPlayerIds}
                    onSetPlayerIndividualRole={setPlayerIndividualRole}
                    onSetFocalPoint={setFocalPoint}
                    onSetSetPieceTaker={setSetPieceTaker}
                    onSetSubstitutionPolicy={setSubstitutionPolicy}
                    onResetPlayerTactics={resetPlayerTactics}
                    teamStyleControl={{
                      tweaks: state.teamStyle,
                      onSetAxis: setTeamStyleAxis,
                      onReset: resetTeamStyle,
                    }}
                    spotlight={currentUclSpotlight}
                    onSelectTactic={(tId) => setNextMatchTactic(tId)}
                    tacticHeaderAction={
                      isCurrentUclMandatory2D ? undefined : <CoachVariationToggle />
                    }
                    onChangeFormation={changeFormation}
                    onSwapSquad={swapSquadPositions}
                    onAutoOptimize={autoOptimizeLineup}
                    onInspectPlayer={(player, slotSubPosition) =>
                      setInspected({ player, slotSubPosition })
                    }
                    onClickOpponentPlayerName={(pid, ctx) => {
                      if (ctx) {
                        setInspected({
                          player: ctx.player,
                          slotSubPosition: ctx.slotSubPosition,
                          overrideContext: ctx,
                        });
                      } else {
                        openPlayerById(pid);
                      }
                    }}
                  >
                    {/* Action Buttons */}
                    <div className="space-y-2">
                      {isCurrentUclMandatory2D && (
                        <div
                          id="ucl-spotlight-mandatory-2d-lock-badge"
                          className="flex items-center gap-1.5 rounded-md border border-amber-400/45 bg-amber-950/25 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-200"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                          빅매치 · 2D로 직접 지휘
                        </div>
                      )}
                      {!state.storyMode && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md bg-canvas/80 px-2.5 py-1.5 text-[11px]">
                          <span className="font-bold text-slate-400 whitespace-nowrap">
                            경기 전 라커룸·터널
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            {(
                              [
                                { id: 'all', label: '항상' },
                                { id: 'spotlight_only', label: '빅매치만' },
                                { id: 'off', label: '건너뛰기' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  saveMatchdayWalkinMode(opt.id);
                                  setWalkinMode(opt.id);
                                }}
                                aria-pressed={walkinMode === opt.id}
                                className={`inline-flex min-h-8 items-center rounded border px-2.5 text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors pointer-coarse:min-h-9 ${
                                  walkinMode === opt.id
                                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                    : 'border-line bg-panel text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div ref={setUclCtaEl} className="flex flex-wrap gap-2 max-sm:[&>.btn-ghost]:flex-1">
                        <button
                          type="button"
                          onClick={() => {
                            setUclSpotlightStopNotice(null);
                            stopUclLiveAuto();
                            handleEnterUcl2DMatch();
                          }}
                          disabled={isUclAutoSimLocked}
                          className="btn-primary flex-1 min-w-[200px] gap-2 px-5 py-3 text-sm touch-manipulation"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          {isCurrentUclMandatory2D
                            ? isLeg2Prep
                              ? '2차전 2D 중계 입장'
                              : '2D 중계 입장'
                            : isLeg2Prep
                              ? '2차전 진행 (2D 중계)'
                              : '경기 진행 (2D 중계)'}
                        </button>
                        {ucl.stage === 'league_phase' && ucl.leaguePhaseRound < 8 ? (
                          <>
                            <button
                              id="ucl-lp-live-auto-btn"
                              type="button"
                              onClick={startLpAutoSim}
                              disabled={isUclAutoSimLocked || isCurrentUclMandatory2D}
                              className="btn-ghost border-sky-400/45 px-4 py-3 text-xs text-sky-100 hover:bg-sky-500/10 touch-manipulation"
                            >
                              <Radio className="h-4 w-4 text-sky-300" />
                              자동진행
                            </button>
                            <button
                              id="ucl-lp-fastsim-btn"
                              type="button"
                              onClick={() => {
                                stopUclLiveAuto();
                                setLpSummaryDismissed(false);
                                setLpFastSimOpen(true);
                              }}
                              disabled={isUclAutoSimLocked || isCurrentUclMandatory2D}
                              className="btn-ghost px-4 py-3 text-xs touch-manipulation"
                            >
                              <FastForward className="h-4 w-4 text-slate-400" />
                              리그 페이즈 스킵
                            </button>
                          </>
                        ) : (
                          <button
                            id="ucl-ko-live-auto-btn"
                            type="button"
                            onClick={startKoAutoSimSingleLeg}
                            disabled={isUclAutoSimLocked || isCurrentUclMandatory2D}
                            title={
                              isCurrentUclMandatory2D
                                ? '빅매치는 건너뛸 수 없습니다. 2D 중계로 지휘하세요.'
                                : undefined
                            }
                            className="btn-ghost border-sky-400/45 px-4 py-3 text-xs text-sky-100 hover:bg-sky-500/10 touch-manipulation"
                          >
                            {isCurrentUclMandatory2D ? (
                              <Lock className="h-3.5 w-3.5 text-amber-300" />
                            ) : (
                              <Radio className="h-4 w-4 text-sky-300" />
                            )}
                            {isCurrentUclMandatory2D
                              ? '자동진행 잠금'
                              : isLeg2Prep
                                ? '2차전 자동진행'
                                : ucl.stage === 'final'
                                  ? '결승 자동진행'
                                  : '1경기 자동진행'}
                          </button>
                        )}
                        <button
                          id="ucl-skip-single-match-btn"
                          type="button"
                          onClick={() => {
                            if (activeBlockingModal !== null || isCurrentUclMandatory2D) return;
                            stopUclLiveAuto();
                            setSkipResultModalOpen(true);
                            simulateSingleMatchInstant();
                          }}
                          disabled={isUclAutoSimLocked || isCurrentUclMandatory2D}
                          title={
                            isCurrentUclMandatory2D
                              ? '빅매치는 건너뛸 수 없습니다. 2D 중계로 지휘하세요.'
                              : undefined
                          }
                          className="btn-ghost px-4 py-3 text-xs touch-manipulation"
                        >
                          {isCurrentUclMandatory2D ? (
                            <Lock className="h-3.5 w-3.5 text-amber-300" />
                          ) : (
                            <FastForward className="h-4 w-4 text-slate-400" />
                          )}
                          {isCurrentUclMandatory2D
                            ? '스킵 잠금'
                            : isLeg2Prep
                              ? '2차전 스킵'
                              : '1경기 스킵'}
                        </button>
                        <TwoTapConfirmButton
                          onConfirm={() => {
                            if (isCurrentUclMandatory2D) return;
                            stopUclLiveAuto();
                            pendingUclSkipCheckRef.current = true;
                            simulateUclToEnd();
                          }}
                          disabled={isUclAutoSimLocked || isCurrentUclMandatory2D}
                          title={
                            isCurrentUclMandatory2D
                              ? '빅매치는 건너뛸 수 없습니다. 2D 중계로 지휘하세요.'
                              : '내 경기까지 모두 자동으로 치르고 대회를 끝냅니다.'
                          }
                          confirmLabel="내 경기 포함 자동 진행 · 한 번 더"
                          className="btn-ghost px-4 py-3 text-xs touch-manipulation"
                          idleClassName="text-slate-400"
                          armedClassName="border-amber-400/60 bg-amber-500/10 text-amber-200"
                        >
                          {isCurrentUclMandatory2D ? (
                            <>
                              <Lock className="h-3.5 w-3.5 text-amber-300" />
                              스킵 잠금
                            </>
                          ) : (
                            '대회 끝까지 스킵'
                          )}
                        </TwoTapConfirmButton>
                      </div>
                    </div>
                  </MatchDayTacticsRoom>
                  </div>
                );
              })()
            ) : (
              /* User Eliminated or Bye (Top 8 skipping Playoff!) */
              <div
                aria-disabled={autoPopupMode !== null || lpFastSimOpen || liveTickerPlaying}
                className={`rounded-lg border border-line bg-panel p-5 sm:p-6 text-center space-y-3.5 ${
                  autoPopupMode !== null || lpFastSimOpen || liveTickerPlaying
                    ? 'pointer-events-none select-none opacity-55'
                    : ''
                }`}
              >
                {userEliminated ? (
                  <>
                    <h3 className="text-lg sm:text-xl font-black text-white break-keep">
                      {ucl.userEliminatedAt === 'league_phase'
                        ? getUserUclResultLabel(ucl, USER_CLUB_ID)
                        : `${getUserUclResultLabel(ucl, USER_CLUB_ID)} 탈락`}
                    </h3>
                    <div className="flex flex-wrap justify-center gap-2">
                      {isUclKoStage(ucl.stage) && (
                        <button
                          id="ucl-ko-spectate-auto-btn"
                          type="button"
                          disabled={autoPopupMode !== null || lpFastSimOpen || liveTickerPlaying}
                          onClick={startKoAutoSimSingleLeg}
                          className="btn-ghost border-sky-400/45 px-4 py-2.5 text-xs sm:text-sm text-sky-100 hover:bg-sky-500/10 touch-manipulation"
                        >
                          <Radio className="h-4 w-4 text-sky-300" />
                          한 경기씩 관전
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={autoPopupMode !== null || lpFastSimOpen || liveTickerPlaying}
                        onClick={simulateUclToEnd}
                        className="btn-primary px-5 py-2.5 text-xs sm:text-sm touch-manipulation"
                      >
                        결승까지 스킵
                      </button>
                      <button
                        type="button"
                        disabled={autoPopupMode !== null || lpFastSimOpen || liveTickerPlaying}
                        onClick={finishUclToSummary}
                        className="btn-ghost px-4 py-2.5 text-xs touch-manipulation"
                      >
                        시즌 결산으로
                      </button>
                    </div>
                  </>
                ) : (
                  /* top 8 in the league phase: straight to the last 16, the playoff is someone else's */
                  <>
                    <div className="hud-chip border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                      리그 페이즈 {ucl.userLeaguePhaseRank}위 · 16강 직행
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-white break-keep">
                      9~24위 플레이오프 진행 중 ({ucl.knockoutLeg}차전)
                    </h3>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        disabled={autoPopupMode !== null || lpFastSimOpen || liveTickerPlaying}
                        onClick={simulateUclPlayoffBye}
                        className="btn-primary px-5 py-2.5 text-xs sm:text-sm touch-manipulation"
                      >
                        16강 대진까지 스킵
                      </button>
                      <button
                        id="ucl-ko-bye-auto-btn"
                        type="button"
                        disabled={autoPopupMode !== null || lpFastSimOpen || liveTickerPlaying}
                        onClick={startKoAutoSimSingleLeg}
                        className="btn-ghost border-sky-400/45 px-4 py-2.5 text-xs text-sky-100 hover:bg-sky-500/10 touch-manipulation"
                      >
                        <Radio className="h-3.5 w-3.5 text-sky-300" />
                        {ucl.knockoutLeg}차전 관전
                      </button>
                      <button
                        type="button"
                        disabled={autoPopupMode !== null || lpFastSimOpen || liveTickerPlaying}
                        onClick={() => simulateSingleMatchInstant()}
                        className="btn-ghost px-4 py-2.5 text-xs touch-manipulation"
                      >
                        {ucl.knockoutLeg}차전 스킵
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Latest UCL Match Result */}
            {ucl.lastUserMatch && (
              <button
                type="button"
                onClick={() => {
                  setInspectedTie(null);
                  setInspectedMatch(ucl.lastUserMatch);
                }}
                className="w-full rounded-lg border border-line bg-panel p-4 text-left space-y-2 transition-colors duration-150 hover:border-sky-400/50 cursor-pointer"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span className="font-bold text-sky-300">
                    직전 UCL 경기 · {currentStageLabel(ucl.lastUserMatch.competitionLabel ?? '')}
                  </span>
                  <span>
                    MOM{' '}
                    <MomNameRating
                      name={ucl.lastUserMatch.momPlayerName}
                      rating={ucl.lastUserMatch.momRating}
                    />{' '}
                    · 상세 보기
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-canvas px-3 sm:px-4 py-3 text-sm font-extrabold text-white">
                  <span className="min-w-0 flex-1 break-keep leading-tight">{clubsById[ucl.lastUserMatch.homeTeamId]?.name}</span>
                  <span className="shrink-0 whitespace-nowrap font-mono text-lg font-black tabular-nums text-emerald-300">
                    {ucl.lastUserMatch.homeGoals} : {ucl.lastUserMatch.awayGoals}
                    {ucl.lastUserMatch.extraTime?.penalties && (
                      <span className="ml-1.5 text-xs text-purple-300">
                        (PK {ucl.lastUserMatch.extraTime.penalties.homePenGoals}-
                        {ucl.lastUserMatch.extraTime.penalties.awayPenGoals})
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 break-keep text-right leading-tight">{clubsById[ucl.lastUserMatch.awayTeamId]?.name}</span>
                </div>
              </button>
            )}
            {ucl.lastUserMatch?.tacticsGrowthReport && (
              <PostMatchTacticsReportCard
                report={ucl.lastUserMatch.tacticsGrowthReport}
                compact
              />
            )}

            {/* Shared Live Knockout Bracket automatically replaces League Phase standings once knockout starts */}
            {isKnockoutStage && (
              <UclBracketTree
                ucl={bracketUclDisplay}
                clubsById={clubsById}
                myClubId={USER_CLUB_ID}
                liveTieOverlays={liveTickerPlaying ? liveOverlays : undefined}
                hideChampion={Boolean(
                  (season.liveHalftime && ucl.stage === 'final') ||
                    (autoPopupMode === 'ko_spectate' && !spectateSettled),
                )}
                onSelectTie={(tie) => {
                  setInspectedMatch(null);
                  setInspectedTie(tie);
                }}
              />
            )}
          </div>

          {/* Right Compact Real-Time Standings (League Phase only; knockout transitions to live bracket above) */}
          {!isKnockoutStage && (
            <div className="lg:col-span-4">
              <CompactLiveStandings
                title="리그 페이즈 순위"
                standings={ucl.standings}
                myClubId={USER_CLUB_ID}
                variant="ucl"
                roundLabel={`${ucl.leaguePhaseRound}/8R`}
                onSelectClub={(teamId) => {
                  const c = clubsById[teamId];
                  if (c) setInspectedClub(c);
                }}
                onOpenFullModal={() => setLpStandingsModalOpen(true)}
              />
            </div>
          )}
        </div>
        );
      })()}

      {/* TAB 2: FULL 36-TEAM LEAGUE PHASE TABLE */}
      {tab === 'standings' && (
        <div className="rounded-lg border border-sky-500/30 bg-ucl p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="hud-title hud-title--sky text-sm tabular-nums">
              UCL 리그 페이즈 순위 ({ucl.leaguePhaseRound}/8R)
            </h2>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              <span className="whitespace-nowrap border-l-2 border-l-emerald-400 pl-1.5 font-semibold text-emerald-400">1~8위 16강 직행</span>
              <span className="whitespace-nowrap border-l-2 border-l-amber-400 pl-1.5 font-semibold text-amber-400">9~24위 플레이오프</span>
              <span className="whitespace-nowrap border-l-2 border-l-rose-500/70 pl-1.5 font-semibold text-rose-400">25~36위 탈락</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] sm:text-xs">
              <thead className="border-b border-line-strong text-[10px] sm:text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                <tr>
                  <th className="py-1.5 sm:py-2 px-1.5 sm:px-2">#</th>
                  <th className="py-1.5 sm:py-2 px-1.5 sm:px-2">구단</th>
                  <th className="py-1.5 sm:py-2 px-2 hidden sm:table-cell">포트 · 자격</th>
                  <th className="py-1.5 sm:py-2 px-1 sm:px-1.5 text-center">경기</th>
                  <th className="py-1.5 sm:py-2 px-1 sm:px-1.5 text-center">승</th>
                  <th className="py-1.5 sm:py-2 px-1 sm:px-1.5 text-center hidden sm:table-cell">무</th>
                  <th className="py-1.5 sm:py-2 px-1 sm:px-1.5 text-center hidden sm:table-cell">패</th>
                  <th className="py-1.5 sm:py-2 px-1 sm:px-1.5 text-center">득실</th>
                  <th className="py-1.5 sm:py-2 px-1.5 sm:px-2 text-center font-bold text-slate-300">승점</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {(() => {
                  // v12.88 before matchday 1: pot order, no rank, no zones (alphabetical 0-point order
                  // put the user "30th" in the red zone)
                  const lpNotStarted = ucl.standings.every((r) => r.played === 0);
                  const strength = (id: string) => {
                    const c = clubsById[id];
                    return c ? (c.att + c.mid + c.def) / 3 : 0;
                  };
                  const rows = lpNotStarted
                    ? [...ucl.standings].sort(
                        (a, b) =>
                          (teamEntryById[a.teamId]?.pot ?? 5) - (teamEntryById[b.teamId]?.pot ?? 5) ||
                          strength(b.teamId) - strength(a.teamId),
                      )
                    : ucl.standings;
                  return rows.map((row, idx) => {
                  const rank = idx + 1;
                  const entry = teamEntryById[row.teamId];
                  const zoneBorder = lpNotStarted
                    ? 'border-l-2 border-l-transparent'
                    : rank <= 8
                      ? 'border-l-2 border-l-emerald-400'
                      : rank <= 24
                        ? 'border-l-2 border-l-amber-400'
                        : 'border-l-2 border-l-rose-500/70';

                  return (
                    <tr
                      key={row.teamId}
                      onClick={() => {
                        const c = clubsById[row.teamId];
                        if (c) setInspectedClub(c);
                      }}
                      className={`${zoneBorder} cursor-pointer transition-colors duration-150 ${
                        row.isUser
                          ? 'bg-emerald-500/15 font-bold text-white hover:bg-emerald-500/22'
                          : 'hover:bg-hover/50 text-slate-300'
                      }`}
                    >
                      <td
                        className={`py-1 sm:py-2 px-1.5 sm:px-2 font-mono font-bold ${
                          lpNotStarted
                            ? 'text-slate-500'
                            : rank <= 8 ? 'text-emerald-400' : rank <= 24 ? 'text-amber-300' : 'text-rose-400'
                        }`}
                      >
                        {lpNotStarted ? '—' : rank}
                      </td>
                      <td className="py-1 sm:py-2 px-1.5 sm:px-2">
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <span
                            className="h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full shrink-0 ring-1 ring-white/30"
                            style={{ backgroundColor: row.primaryColor }}
                          />
                          <span className="min-w-0 break-keep leading-tight hover:text-sky-300">
                            {row.teamName}
                          </span>
                        </div>
                      </td>
                      <td className="py-1 sm:py-2 px-2 text-[11px] font-normal text-slate-500 hidden sm:table-cell">
                        {entry?.originLabel ? `Pot ${entry.pot} · ${entry.originLabel}` : '—'}
                      </td>
                      <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center font-mono">
                        {row.played}
                      </td>
                      <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center font-mono">
                        {row.won}
                      </td>
                      <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center font-mono hidden sm:table-cell">
                        {row.drawn}
                      </td>
                      <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center font-mono hidden sm:table-cell">
                        {row.lost}
                      </td>
                      <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center font-mono">
                        {row.goalDifference >= 0
                          ? `+${row.goalDifference}`
                          : row.goalDifference}
                      </td>
                      <td className="py-1 sm:py-2 px-1.5 sm:px-2 text-center font-mono text-xs sm:text-sm font-black text-white">
                        {row.points}
                      </td>
                    </tr>
                  );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: AUTHENTIC ORTHOGONAL KNOCKOUT BRACKET TREE */}
      {tab === 'bracket' && (
        <UclBracketTree
          ucl={ucl}
          clubsById={clubsById}
          onSelectTie={(tie) => {
            setInspectedMatch(null);
            setInspectedTie(tie);
          }}
        />
      )}

      {/* TAB 4: UCL INDIVIDUAL STATS */}
      {tab === 'stats' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {[
            { title: '득점', list: uclLeaders.scorers, metric: (s: (typeof uclLeaders.scorers)[0]) => `${s.goals}골` },
            { title: '도움', list: uclLeaders.assisters, metric: (s: (typeof uclLeaders.assisters)[0]) => `${s.assists}도움` },
            { title: '평점 (2경기 이상)', list: uclLeaders.ratings, metric: (s: (typeof uclLeaders.ratings)[0]) => s.avgRating.toFixed(2) },
          ].map((col) => (
            <div
              key={col.title}
              className="rounded-lg border border-line bg-panel p-3.5 sm:p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="hud-title hud-title--gold min-w-0 text-xs">
                  {col.title}
                </h3>
                <span className="shrink-0 whitespace-nowrap text-[10px] text-slate-500">이름을 누르면 상세 기록</span>
              </div>
              {col.list.length === 0 ? (
                <p className="empty-state">
                  아직 기록 없음
                </p>
              ) : (
                <div className="divide-y divide-line text-xs tabular-nums">
                  {col.list.map((st, idx) => (
                    <div
                      key={`${col.title}-${st.teamId}-${st.playerId}`}
                      className={`flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left ${
                        st.isUserTeam
                          ? 'bg-emerald-500/15 font-bold text-emerald-200'
                          : 'text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-4 shrink-0 font-mono text-[11px] text-slate-500">
                          {idx + 1}
                        </span>
                        {(() => {
                          const nat = getPlayerNationalityMeta(st.playerId);
                          return nat ? (
                            <CountryFlagSvg
                              code={nat.nationalityCode}
                              nationality={nat.nationality}
                              size="xs"
                            />
                          ) : null;
                        })()}
                        <PlayerNameButton
                          onClick={() => openPlayerById(st.playerId, st)}
                          className="font-semibold"
                        >
                          {st.playerName}
                        </PlayerNameButton>
                        <span className="text-[10px] text-slate-500 shrink-0">
                          {st.teamShortName}
                        </span>
                      </div>
                      <span className="font-mono font-black text-amber-300 shrink-0 whitespace-nowrap">
                        {col.metric(st)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: SQUAD & TACTICS (Unified Layout matching Regular League SquadManagerModal + Training Ground) */}
      {tab === 'squad' && (() => {
        const uclEditLocked = false;
        const focusedIds = season.focusedDevelopmentPlayerIds ?? [];
        const premonitions = season.awakeningPremonitions ?? {};
        const premonitionCount = Object.keys(premonitions).length;
        const adaptationMatches = season.playerAdaptationMatches ?? {};
        const squadPlayers = [...state.starters, ...state.bench].filter(
          (p): p is Player => p !== null,
        );
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
              {/* Left: Manager Trait + Formation/Tactic Controls + Live Formation Pitch (5 cols) */}
              <div className="lg:col-span-5 space-y-3">
                <ManagerTraitBadgeCard
                  traitId={state.manager.traitId}
                  starters={state.starters}
                  tactic={season.defaultTactic}
                  formation={state.formation}
                  compact
                />

                <div
                  className={`rounded-lg border border-line bg-canvas p-3 space-y-2.5 ${
                    uclEditLocked ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="hud-title hud-title--sky text-[11px]">
                      포메이션 · 기본 전술
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        id="ucl-squad-line-ovr"
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-line px-2 py-0.5 text-[11px] font-bold text-slate-400 tabular-nums"
                      >
                        공격{' '}
                        <strong className="text-white">
                          {formatDecimal1(ratings.effectiveAtt)}
                        </strong>{' '}
                        중원{' '}
                        <strong className="text-white">
                          {formatDecimal1(ratings.effectiveMid)}
                        </strong>{' '}
                        수비{' '}
                        <strong className="text-white">
                          {formatDecimal1(ratings.effectiveDef)}
                        </strong>
                      </span>
                      <button
                        id="ucl-squad-open-always-fa-btn"
                        type="button"
                        disabled={uclEditLocked}
                        onClick={() => setAlwaysFaOpen(true)}
                        className="btn-ghost min-h-9 gap-1.5 rounded-md border-emerald-500/40 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/12 whitespace-nowrap tabular-nums"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        FA 영입
                        <span className="rounded bg-emerald-500/20 px-1 py-px text-[10px] font-black text-emerald-200">
                          {faSigningsRemaining}/{MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={uclEditLocked}
                        onClick={autoOptimizeLineup}
                        className="btn-ghost min-h-9 rounded-md border-emerald-500/45 px-2.5 py-0.5 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
                      >
                        빠른 선발
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                    {FORMATION_LIST.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        disabled={uclEditLocked}
                        title={f.name}
                        onClick={() => changeFormation(f.id)}
                        className={`min-h-9 rounded-md border py-1.5 px-1 text-[11px] font-bold tabular-nums cursor-pointer disabled:cursor-not-allowed truncate transition-colors duration-150 ${
                          state.formation === f.id
                            ? 'border-sky-400/55 bg-sky-500/15 text-white'
                            : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
                        }`}
                      >
                        {formatFormationShort(f.id)}
                      </button>
                    ))}
                  </div>
                  <div className="pt-1.5 border-t border-line space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500">
                      기본 전술
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {TACTIC_LIST.map((t) => {
                        const isMgrPreferred = state.manager.traitId
                          ? MANAGER_TRAITS[state.manager.traitId]?.synergyTactic === t.id
                          : false;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={uclEditLocked}
                            title={isMgrPreferred ? `${t.shortName} · 감독 추천 전술` : t.shortName}
                            onClick={() => setDefaultTactic(t.id as TacticId)}
                            className={`relative min-h-9 min-w-0 truncate rounded-md border px-0.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:cursor-not-allowed transition-colors duration-150 ${
                              season.defaultTactic === t.id
                                ? 'border-emerald-500/60 bg-emerald-500/10 text-white'
                                : isMgrPreferred
                                  ? 'border-line-strong text-slate-200 hover:bg-hover hover:text-white'
                                  : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
                            }`}
                          >
                            {isMgrPreferred && (
                              <span aria-hidden="true" className="pointer-events-none absolute right-0 top-0 text-[10px] leading-none text-amber-300">★</span>
                            )}
                            {t.shortName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mx-auto max-w-[440px]">
                  <PitchBoard
                    formation={state.formation}
                    starters={state.starters}
                    bench={state.bench}
                    chemistry={chemistry}
                    managerTraitId={state.manager.traitId}
                    tactic={season.defaultTactic}
                    playerTactics={state.playerTactics}
                    conditionByPlayerId={season.playerConditions}
                    selectedSlot={uclEditLocked ? null : swapPick}
                    missionHighlightPlayerIds={
                      state.storyMode?.missionKeyPlayerIds?.length
                        ? new Set(state.storyMode.missionKeyPlayerIds)
                        : undefined
                    }
                    onSlotClick={uclEditLocked ? undefined : handleSquadSlotClick}
                    onSlotSwap={uclEditLocked ? undefined : swapSquadPositions}
                    onStarterRoleChipClick={
                      uclEditLocked
                        ? undefined
                        : (player) => {
                            setSwapPick(null);
                            setSquadRightTab('tactics');
                            setUclRolePickerPlayerId(player.id);
                          }
                    }
                    onInspectPlayer={(player, slotSubPosition) =>
                      setInspected({ player, slotSubPosition })
                    }
                    headerRight={
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-bold text-slate-400 tabular-nums">
                        공격{' '}
                        <strong className="text-white">
                          {formatDecimal1(ratings.effectiveAtt)}
                        </strong>{' '}
                        중원{' '}
                        <strong className="text-white">
                          {formatDecimal1(ratings.effectiveMid)}
                        </strong>{' '}
                        수비{' '}
                        <strong className="text-white">
                          {formatDecimal1(ratings.effectiveDef)}
                        </strong>
                      </span>
                    }
                    showBench
                    showChemBreakdown
                    compact
                  />
                </div>
              </div>

              {/* Right: Switchable [선수 전술 | 감독·효과 | 훈련장 | 아카데미 | 성장 기록 | 목록·기록] Panel beside Live Formation (7 cols) */}
              <div
                id={SQUAD_RIGHT_PANEL_ID}
                ref={squadRightRef}
                {...squadRightSwipeHandlers}
                className="scroll-mt-14 lg:col-span-7 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid w-full grid-cols-3 border-b border-line xl:flex">
                    <button
                      type="button"
                      onClick={() => setSquadRightTab('tactics')}
                      className={`-mb-px inline-flex min-h-9 items-center justify-center gap-1 border-b-2 px-1.5 py-2 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        squadRightTab === 'tactics'
                          ? 'border-sky-400 text-sky-100'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <UserCog className="w-3.5 h-3.5 text-sky-300" />
                      선수 전술
                      <span className="rounded bg-sky-500/20 px-1.5 py-px text-[10px] font-black text-sky-200 tabular-nums">
                        {(state.playerTactics?.individualRoles.length ?? 0)}/{MAX_INDIVIDUAL_ROLES}
                      </span>
                    </button>
                    <button
                      id="ucl-squad-effects-tab-btn"
                      type="button"
                      onClick={() => setSquadRightTab('effects')}
                      className={`-mb-px inline-flex min-h-9 items-center justify-center gap-1 border-b-2 px-1.5 py-2 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        squadRightTab === 'effects'
                          ? 'border-sky-400 text-sky-100'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Gauge className="w-3.5 h-3.5 text-sky-300" />
                      감독·효과
                    </button>
                    <button
                      type="button"
                      onClick={() => setSquadRightTab('training')}
                      className={`-mb-px inline-flex min-h-9 items-center justify-center gap-1 border-b-2 px-1.5 py-2 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        squadRightTab === 'training'
                          ? premonitionCount > 0
                            ? 'border-violet-400 text-cyan-100'
                            : 'border-teal-400 text-teal-100'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Dumbbell
                        className={`w-3.5 h-3.5 ${
                          premonitionCount > 0 ? 'text-cyan-300' : 'text-teal-300'
                        }`}
                      />
                      훈련장
                      <span
                        className={`rounded px-1.5 py-px text-[10px] font-black tabular-nums ${
                          premonitionCount > 0
                            ? 'bg-violet-500/35 text-violet-100'
                            : 'bg-teal-500/20 text-teal-200'
                        }`}
                      >
                        {premonitionCount > 0
                          ? `⚡${premonitionCount}`
                          : `${focusedIds.length}/${MAX_FOCUSED_DEVELOPMENT_PLAYERS}`}
                      </span>
                    </button>
                    <button
                      id="ucl-squad-academy-tab-btn"
                      type="button"
                      onClick={() => setSquadRightTab('academy')}
                      className={`-mb-px inline-flex min-h-9 items-center justify-center gap-1 border-b-2 px-1.5 py-2 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        squadRightTab === 'academy'
                          ? hasAcademyBreakthrough
                            ? 'border-amber-400 text-amber-100'
                            : 'border-emerald-400 text-emerald-100'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <GraduationCap
                        className={`w-3.5 h-3.5 ${
                          hasAcademyBreakthrough ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      />
                      아카데미
                      <span
                        className={`rounded px-1.5 py-px text-[10px] font-black tabular-nums ${
                          hasAcademyBreakthrough
                            ? 'bg-amber-500/25 text-amber-200'
                            : 'bg-emerald-500/18 text-emerald-200'
                        }`}
                      >
                        {hasAcademyBreakthrough
                          ? `★${academyYouth.length}`
                          : `${academyYouth.length}/${ACADEMY_MAX_SLOTS}`}
                      </span>
                    </button>
                    <button
                      id="ucl-squad-growth-tab-btn"
                      type="button"
                      onClick={() => setSquadRightTab('growth')}
                      className={`-mb-px inline-flex min-h-9 items-center justify-center gap-1 border-b-2 px-1.5 py-2 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        squadRightTab === 'growth'
                          ? 'border-sky-400 text-sky-100'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-sky-300" />
                      성장 기록
                      {squadGrowth.newCount > 0 && squadRightTab !== 'growth' && (
                        <span className="rounded bg-sky-500/20 px-1.5 py-px text-[10px] font-black text-sky-200 tabular-nums">
                          {squadGrowth.newCount > 99 ? '99+' : squadGrowth.newCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSquadRightTab('stats')}
                      className={`-mb-px inline-flex min-h-9 items-center justify-center gap-1 border-b-2 px-1.5 py-2 text-[11px] sm:text-xs xl:flex-auto font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        squadRightTab === 'stats'
                          ? 'border-sky-400 text-white'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <ListOrdered className="w-3.5 h-3.5 text-sky-400" />
                      목록·기록
                      <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                        ({squadPlayers.length})
                      </span>
                    </button>
                  </div>

                  {squadRightTab === 'stats' && (
                    <span className="hidden sm:block text-right text-[11px] text-slate-400">
                      이름을 누르면 대회별 기록
                    </span>
                  )}
                </div>

                <div data-swipe-body>
                {squadRightTab === 'tactics' ? (() => {
                  const uclNextOpp =
                    isUserNextMatch && nextHome && nextAway
                      ? nextHome.id === USER_CLUB_ID
                        ? nextAway
                        : nextHome
                      : null;
                  return (
                    <div className="space-y-2.5">
                    <TeamStylePanel
                      tactic={state.defaultTactic}
                      tweaks={state.teamStyle}
                      starters={state.starters}
                      locked={uclEditLocked}
                      onSetAxis={setTeamStyleAxis}
                      onReset={resetTeamStyle}
                    />
                    <PlayerTacticsPanel
                      playerTactics={state.playerTactics}
                      starters={state.starters}
                      pitchBench={state.bench}
                      formation={state.formation}
                      activeTactic={activeTactic}
                      managerTraitId={state.manager.traitId}
                      locked={uclEditLocked}
                      nextOpponent={
                        uclNextOpp
                          ? {
                              opponent: uclNextOpp,
                              opponentRoster: uclNextOppRoster,
                              isHome: nextHome?.id === USER_CLUB_ID,
                            }
                          : null
                      }
                      externalPickerPlayerId={uclRolePickerPlayerId}
                      onClearExternalPicker={() => setUclRolePickerPlayerId(null)}
                      focusedPlayerIds={focusedIds}
                      roleFamiliarity={season.roleFamiliarity}
                      onSetPlayerIndividualRole={setPlayerIndividualRole}
                      onSetFocalPoint={setFocalPoint}
                      onSetSetPieceTaker={setSetPieceTaker}
                      onSetSubstitutionPolicy={setSubstitutionPolicy}
                      onResetPlayerTactics={resetPlayerTactics}
                    />
                    </div>
                  );
                })() : squadRightTab === 'effects' ? (
                  <ManagerTacticsEffectsGuide
                    traitId={state.manager.traitId}
                    staffCoachId={season.staffCoach?.hiredCoachId ?? null}
                    tactic={state.defaultTactic}
                    opponentTactic={
                      isUserNextMatch && nextHome && nextAway
                        ? (nextHome.id === USER_CLUB_ID ? nextAway : nextHome).defaultTactic
                        : null
                    }
                    roles={(state.playerTactics?.individualRoles ?? []).flatMap((r) => {
                      const p = [...state.starters, ...state.bench].find((x) => x?.id === r.playerId);
                      return p ? [{ playerName: p.name, roleId: r.roleId }] : [];
                    })}
                  />
                ) : squadRightTab === 'academy' ? (
                  <AcademyPanel
                    clubName={state.userClub.name}
                    academyYouth={academyYouth}
                    academyGrowthEvents={academyGrowthEvents}
                    starters={state.starters}
                    bench={state.bench}
                    editLocked={uclEditLocked}
                    onCallUpYouth={callUpAcademyYouth}
                    onInspectPlayer={(player) => setInspected({ player })}
                  />
                ) : squadRightTab === 'growth' ? (
                  <SquadGrowthHistoryTab
                    overview={squadGrowth.overview}
                    starters={state.starters}
                    playerTactics={state.playerTactics}
                    focusedPlayerIds={focusedIds}
                    awakeningPremonitions={premonitions}
                    awakeningProgressByPlayerId={season.awakeningProgressByPlayerId ?? {}}
                    academyGrowthEvents={academyGrowthEvents}
                    onOpenTraining={() => setSquadRightTab('training')}
                    onInspectPlayer={(playerId) => openPlayerById(playerId)}
                  />
                ) : squadRightTab === 'training' ? (
                  <TrainingGroundTab
                    starters={state.starters}
                    bench={state.bench}
                    formation={state.formation}
                    chemistry={chemistry}
                    managerTraitId={state.manager.traitId}
                    managerName={state.manager.name}
                    managerAvatar={state.manager.avatar}
                    userClub={state.userClub}
                    staffCoachId={season.staffCoach?.hiredCoachId ?? null}
                    focusedPlayerIds={focusedIds}
                    awakeningProgressByPlayerId={
                      season.awakeningProgressByPlayerId ?? {}
                    }
                    awakeningPremonitions={premonitions}
                    awakenedPlayers={season.awakenedPlayers ?? {}}
                    allPlayerStats={season.allPlayerStats ?? {}}
                    currentSeasonNumber={
                      season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1
                    }
                    isStoryMode={Boolean(state.storyMode)}
                    storyFocusPlayerIds={season.storyFocusPlayerIds}
                    missionKeyPlayerIds={state.storyMode?.missionKeyPlayerIds}
                    academyYouthCount={academyYouth.length}
                    hasAcademyBreakthrough={hasAcademyBreakthrough}
                    onOpenAcademyTab={() => setSquadRightTab('academy')}
                    editLocked={uclEditLocked}
                    onToggleFocusedPlayer={toggleFocusedDevelopmentPlayer}
                    onInspectPlayer={(playerId) => openPlayerById(playerId)}
                  />
                ) : (
                  /* 16-Player UCL Squad Stats List */
                  <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="hud-title hud-title--mono min-w-0">
                        UCL 기록
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[11px] text-slate-500 tabular-nums">
                        집중 육성 {focusedIds.length}/{MAX_FOCUSED_DEVELOPMENT_PLAYERS}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {squadPlayers.map((p, idx) => {
                        const st =
                          season.uclPlayerStats[p.id] ??
                          season.uclPlayerStats[`${USER_CLUB_ID}::${p.id}`];
                        const isStarter = idx < 11;
                        const slotSyn = isStarter
                          ? chemistry.slotSynergies[idx]
                          : undefined;
                        const cond = season.playerConditions?.[p.id] ?? null;
                        const ovrBreakdown = computeFullPlayerOvrBreakdown({
                          baseOvr: p.ovr,
                          synergyBonus: slotSyn?.totalBonus ?? 0,
                          adaptationPenalty: slotSyn?.adaptationPenalty ?? 0,
                          condition: cond,
                        });
                        const isFocused = focusedIds.includes(p.id);
                        const hasPremonition = Boolean(premonitions[p.id]);
                        const adaptRem = adaptationMatches[p.id] ?? 0;
                        const canFocus = isEligibleForFocusedDevelopment(
                          p,
                          season.awakenedPlayers,
                        );
                        return (
                          <div
                            key={`ucl-sq-${p.id}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-md bg-slate-400/5 px-2.5 py-2 text-xs tabular-nums"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                                  isStarter
                                    ? 'bg-sky-500/20 text-sky-300'
                                    : 'bg-slate-400/7 text-slate-500'
                                }`}
                              >
                                {isStarter ? '선발' : '벤치'}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1">
                                  <CountryFlagSvg
                                    code={p.nationalityCode}
                                    nationality={p.nationality}
                                    size="xs"
                                  />
                                  <PlayerNameButton
                                    onClick={() => openPlayerById(p.id, st)}
                                    className="font-bold text-slate-100"
                                  >
                                    {p.name}
                                  </PlayerNameButton>
                                  {hasPremonition && (
                                    <span className="rounded border border-violet-400/60 bg-violet-500/25 px-1.5 py-px text-[10px] font-black text-violet-100 whitespace-nowrap">
                                      ⚡꿈틀
                                    </span>
                                  )}
                                  {adaptRem > 0 && (
                                    <span className="hud-chip border-sky-400/35 bg-sky-500/15 px-1 text-[10px] text-sky-200">
                                      적응 {adaptRem}경기
                                    </span>
                                  )}
                                  {canFocus && !uclEditLocked && (
                                    <button
                                      type="button"
                                      disabled={
                                        !isFocused &&
                                        focusedIds.length >= MAX_FOCUSED_DEVELOPMENT_PLAYERS
                                      }
                                      onClick={() => toggleFocusedDevelopmentPlayer(p.id)}
                                      className={`relative min-h-8 rounded border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors duration-150 ${
                                        isFocused
                                          ? 'border-teal-400/60 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25 cursor-pointer'
                                          : focusedIds.length < MAX_FOCUSED_DEVELOPMENT_PLAYERS
                                            ? 'border-line-strong text-slate-400 hover:border-teal-400/50 hover:bg-hover hover:text-teal-200 cursor-pointer'
                                            : 'border-line text-slate-600 cursor-not-allowed'
                                      }`}
                                      title={
                                        isFocused
                                          ? '집중 육성 해제'
                                          : '집중 육성 지정 (OVR 89 이하 최대 2명 · 85~89는 성장 느림)'
                                      }
                                    >
                                      {isFocused ? '✓ 육성' : '+ 육성'}
                                    </button>
                                  )}
                                  {(() => {
                                    if (!cond) return null;
                                    const inj = isPlayerActivelyInjured(cond);
                                    const mt = getMoraleTier(cond.morale);
                                    return (
                                      <>
                                        <SuspensionChip condition={cond} compact />
                                        {inj && cond.injury && (
                                          <PixelStatusIcon
                                            variant="injury"
                                            size={11}
                                            title={getInjuryTooltip(cond.injury)}
                                          />
                                        )}
                                        {mt === 'ecstatic' && (
                                          <PixelStatusIcon
                                            variant="morale_high"
                                            size={11}
                                            title={`사기 ${getMoraleLabel(cond.morale)}`}
                                          />
                                        )}
                                        {mt === 'frozen' && (
                                          <PixelStatusIcon
                                            variant="morale_low"
                                            size={11}
                                            title={`사기 ${getMoraleLabel(cond.morale)}`}
                                          />
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>
                                <div
                                  className="text-[10px] text-slate-500 flex flex-wrap items-center gap-1"
                                  title={ovrBreakdown.summaryLine}
                                >
                                  <span>
                                    {formatMainPositions(p)} · OVR {p.ovr}
                                  </span>
                                  {ovrBreakdown.synergyBonus > 0 && (
                                    <span className="font-bold text-emerald-300">
                                      +{ovrBreakdown.synergyBonus}
                                    </span>
                                  )}
                                  {ovrBreakdown.moraleBonus !== 0 && (
                                    <span
                                      className={`font-bold ${
                                        ovrBreakdown.moraleBonus > 0
                                          ? 'text-amber-300'
                                          : 'text-sky-300'
                                      }`}
                                    >
                                      {ovrBreakdown.moraleBonus > 0
                                        ? `+${ovrBreakdown.moraleBonus}`
                                        : ovrBreakdown.moraleBonus}
                                    </span>
                                  )}
                                  {ovrBreakdown.isUnavailableInjured ? (
                                    <span className="font-bold text-rose-400">
                                      (결장)
                                    </span>
                                  ) : (
                                    ovrBreakdown.injuryPenalty < 0 && (
                                      <span className="font-bold text-rose-400">
                                        {ovrBreakdown.injuryPenalty}
                                      </span>
                                    )
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="text-right text-[11px] text-slate-300 shrink-0">
                              <div>
                                {st?.appearances ?? 0}경기 ·{' '}
                                <strong className="text-amber-300">
                                  {st?.goals ?? 0}골 {st?.assists ?? 0}도움
                                </strong>
                              </div>
                              <div className="text-[10px] text-slate-500">
                                평점{' '}
                                {st && st.appearances > 0
                                  ? st.avgRating.toFixed(1)
                                  : '-'}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === 'clubhouse' && !state.storyMode && (
        <ClubhouseCampusView
          paused={
            activeBlockingModal !== null ||
            autoPopupMode !== null ||
            lpFastSimOpen ||
            matchdayRoomOpen ||
            newsModalOpen ||
            phoneTarget !== null ||
            alwaysFaOpen ||
            uclOddsOpen ||
            trophyCabinetOpen ||
            Boolean(inspected) ||
            Boolean(inspectedMatch) ||
            Boolean(inspectedTie) ||
            Boolean(inspectedClub)
          }
          nextMatchSummary={
            uclNextOpponent
              ? {
                  opponentName: uclNextOpponent.name,
                  isHome: isUserHomeUclNext,
                  isNeutral: ucl.stage === 'final',
                  // the round is named once, by roundLabel
                  competitionLabel: nextKnockoutInfo
                    ? 'UCL'
                    : (ucl.seasonLabel ?? 'UEFA 챔피언스리그'),
                  roundLabel: nextKnockoutInfo
                    ? `${UCL_STAGE_LABELS[nextKnockoutInfo.tie.stage]}${
                        nextKnockoutInfo.tie.stage === 'final'
                          ? ''
                          : ` ${ucl.knockoutLeg}차전`
                      }`
                    : `리그 페이즈 ${ucl.leaguePhaseRound + 1}/8R`,
                }
              : null
          }
          onOpenTacticsTab={() => {
            setTab('squad');
            setSquadRightTab('tactics');
          }}
          onOpenTrainingTab={() => {
            setTab('squad');
            setSquadRightTab('training');
            revealSquadPanel();
          }}
          onOpenAcademyTab={() => {
            setTab('squad');
            setSquadRightTab('academy');
            revealSquadPanel();
          }}
          onOpenMatchTab={() => setTab('match')}
          onOpenTrophyCabinet={handleOpenTrophyCabinet}
          onOpenPhone={setPhoneTarget}
          onInspectPlayer={(playerId) => openPlayerById(playerId)}
        />
      )}

      {!state.storyMode && (
        <NewsFeedModal
          open={newsModalOpen}
          feed={season.newsFeed}
          clubName={state.userClub.name}
          managerAvatar={state.manager.avatar}
          clubPrimaryColor={state.userClub.primaryColor}
          clubSecondaryColor={state.userClub.secondaryColor}
          onClose={() => setNewsModalOpen(false)}
          onMarkRead={markNewsRead}
        />
      )}

      {alwaysFaOpen && (
        <FreeAgentMarketModal
          onClose={() => setAlwaysFaOpen(false)}
          editLocked={Boolean(autoPopupMode)}
        />
      )}

      {phoneTarget && <ManagerPhoneSheet target={phoneTarget} onClose={() => setPhoneTarget(null)} />}

      {uclOddsOpen && (() => {
        const uclStep = getUclOddsStepInfo(ucl);
        return (
          <LiveOddsModal
            mode="ucl"
            titleHistory={uclOddsHistories.uclTitleOddsHistory}
            mvpHistory={uclOddsHistories.ballonDorOddsHistory}
            totalRounds={uclStep.maxSteps}
            currentRound={uclStep.step}
            userClubName={state.userClub.name}
            leagueName={ucl.seasonLabel ?? 'UEFA 챔피언스리그'}
            subtitle={formatUclOddsSubtitle(ucl.seasonLabel ?? '챔피언스리그', uclStep)}
            awardName={oddsAwardName}
            onClose={() => setUclOddsOpen(false)}
          />
        );
      })()}

      <TrophyCabinetModal
        open={trophyCabinetOpen}
        onClose={() => setTrophyCabinetOpen(false)}
        clubName={state.userClub.name}
        leagueId={season.leagueId}
        cupName={season.cup?.meta.koreanName ?? '자국 컵'}
        items={liveTrophyItems}
        currentSeasonNumber={
          (season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1) as
            | 1
            | 2
            | 3
        }
        theme={resolveEquippedCabinet(legacyState.mastery)}
        relics={resolveShownRelics(legacyState.mastery)}
      />

      {matchdayRoomOpen && !state.storyMode && uclNextOpponent && (
        <MatchdayLockerTunnelView
          opponent={uclNextOpponent}
          opponentRoster={uclNextOppRoster}
          opponentSubtitle={
            uclNextOppEntry
              ? `Pot ${uclNextOppEntry.pot} · ${uclNextOppEntry.originLabel}`
              : undefined
          }
          isHome={isUserHomeUclNext}
          isFinal={ucl.stage === 'final'}
          competitionLabel={
            nextKnockoutInfo
              ? 'UCL'
              : (ucl.seasonLabel ?? 'UEFA 챔피언스리그')
          }
          roundLabel={
            nextKnockoutInfo
              ? `${UCL_STAGE_LABELS[nextKnockoutInfo.tie.stage]}${
                  nextKnockoutInfo.tie.stage === 'final'
                    ? ''
                    : ` ${ucl.knockoutLeg}차전`
                }`
              : `리그 페이즈 ${ucl.leaguePhaseRound + 1}/8R`
          }
          headerAccent="ucl"
          firstLegBanner={uclFirstLegBanner}
          spotlight={currentUclSpotlight}
          walkinMode={walkinMode}
          onWalkinModeChange={setWalkinMode}
          onEnterLive2D={() => {
            setMatchdayRoomOpen(false);
            startLiveMatch();
          }}
          onClose={() => setMatchdayRoomOpen(false)}
          activeTactic={activeTactic}
          defaultTactic={season.defaultTactic}
          formation={state.formation}
          starters={state.starters}
          bench={state.bench}
          chemistry={chemistry}
          managerTraitId={state.manager.traitId}
          tacticalHistory={season.tacticalAdaptation?.history}
          staffCoachId={season.staffCoach?.hiredCoachId ?? null}
          playerTactics={state.playerTactics}
          roleFamiliarity={season.roleFamiliarity}
          focusedPlayerIds={season.focusedDevelopmentPlayerIds}
          onSelectTactic={(tId) => setNextMatchTactic(tId)}
          onChangeFormation={changeFormation}
          onSwapSquad={swapSquadPositions}
          onAutoOptimize={autoOptimizeLineup}
          onInspectPlayer={(player, slotSubPosition) =>
            setInspected({ player, slotSubPosition })
          }
          onClickOpponentPlayerName={(pid, ctx) => {
            if (ctx) {
              setInspected({
                player: ctx.player,
                slotSubPosition: ctx.slotSubPosition,
                overrideContext: ctx,
              });
            } else {
              openPlayerById(pid);
            }
          }}
          onSetPlayerIndividualRole={setPlayerIndividualRole}
          onSetFocalPoint={setFocalPoint}
          onSetSetPieceTaker={setSetPieceTaker}
          onSetSubstitutionPolicy={setSubstitutionPolicy}
          onResetPlayerTactics={resetPlayerTactics}
        />
      )}
    </div>
  );
}
