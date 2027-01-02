import {
  ArrowLeftRight,
  Award,
  Building2,
  Check,
  ChevronRight,
  FastForward,
  Lock,
  Newspaper,
  Play,
  Radio,
  SkipForward,
  SlidersHorizontal,
  Star,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FORMATIONS, formatFormationShort } from '../../data/formations';
import { getStoryNoUclReason } from '../../data/story/storyRegistry';
import { MAX_ALWAYS_FA_SIGNINGS_PER_SEASON } from '../../engine/alwaysFaMarketEngine';
import {
  buildFfpPenaltyHelpItems,
  formatFfpBadgeSummary,
} from '../../engine/budgetEngine';
import {
  formatMoraleLabel,
  getMoraleTier,
  isPlayerActivelyInjured,
  isPlayerSuspended,
} from '../../engine/conditionEngine';
import {
  CUP_STAGE_LABELS,
  didUserWinCup,
  findUserCupMatch,
  getUserCupResultLabel,
} from '../../engine/cupEngine';
import { getLeagueById, LEAGUES } from '../../engine/dataLoader';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { ensureSeasonOddsHistories } from '../../engine/oddsEngine';
import { describeLeagueRank, getUserRank } from '../../engine/standingsEngine';
import { TACTICS } from '../../engine/tacticEngine';
import { getNextTransferWindowRound } from '../../engine/transferEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useGame } from '../../store/GameContext';
import type { BigMatchSpotlightInfo } from '../../types/game';
import type {
  Club,
  LeagueId,
  MatchResult,
  PlayerSeasonStats,
} from '../../types/league';
import { formatDecimal1, formatSignedDelta1, formatSignedEuroM } from '../../utils/numberFormat';
import {
  buildPlayerCompetitionBreakdown,
  getPlayerNationalityMeta,
  resolveClubRoster,
  resolvePlayerById,
} from '../../utils/playerLookup';
import { useSoloTacticEditSession } from '../../hooks/useSoloTacticEditPause';
import { ClubSquadModal } from '../common/ClubSquadModal';
import { ClubTag } from '../common/ClubTag';
import { MomNameRating } from '../common/MomNameRating';
import { CompactLiveStandings } from '../common/CompactLiveStandings';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { FreeAgentMarketModal } from '../common/FreeAgentMarketModal';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { CoachVariationToggle } from './CoachVariationToggle';
import { coachVariationLine } from '../../engine/tacticalAdaptationEngine';
import { JerseySvg } from '../common/JerseySvg';
import { LiveOddsModal } from '../common/LiveOddsGraphPanel';
import { MatchDetailModal } from '../common/MatchDetailModal';
import {
  getDomesticCupTrophyVariant,
  PixelTrophySvg,
} from '../common/PixelTrophySvg';
import { PixelStatusIcon } from '../common/PixelStatusIcon';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { PlayerNameButton } from '../common/PlayerNameButton';
import {
  matchResultToCastMatch,
  SOLO_LIVE_INTERMISSION_MS,
  SOLO_LIVE_INTERMISSION_TICK_MS,
  SOLO_LIVE_SPEED_OPTIONS,
  SoloLiveScoreboard,
} from '../common/SoloLiveScoreboard';
import type { SoloLiveDurationMs } from '../common/SoloLiveScoreboard';
import { NewsFeedModal } from '../common/NewsFeedModal';
import { StaffCoachBadge } from '../common/StaffCoachBadge';
import {
  getSeenTrophyCount,
  markTrophiesSeen,
  TrophyCabinetModal,
} from '../common/TrophyCabinetView';
import { resolveEquippedCabinet, resolveShownRelics } from '../../engine/masteryEngine';
import { buildLiveTrophyCabinet } from '../../engine/trophyCabinetEngine';
import { TransferMarketModal } from '../transfer/TransferMarketModal';
import { StoryChecklistTracker } from '../story/StoryChecklistTracker';
import { CupBracketView } from './CupBracketView';
import { CupChampionModal } from './CupChampionModal';
import { FastSimModal } from './FastSimModal';
import { LeagueLeadersSideCard } from './LeagueLeadersSideCard';
import {
  LiveMatchBroadcast,
  shouldRenderLiveMatchBroadcast,
} from './LiveMatchBroadcast';
import { MatchDayTacticsRoom } from './MatchDayTacticsRoom';
import { SeasonTodoLine } from './SeasonTodoLine';
import { SQUAD_PITCH_ID, SQUAD_SHAPE_ID, useRevealSquadPanel } from '../../hooks/useRevealSquadPanel';
import { listSeasonTodos, type SeasonTodoId } from '../../engine/seasonTodoEngine';
import { OpponentHistoryLine } from './OpponentHistoryLine';
import { MatchReportPanel } from './MatchReportPanel';
import {
  SquadManagerModal,
  type SquadRightPanelTab,
} from './SquadManagerModal';
import { ManagerPhoneSheet, type PhoneTarget } from '../phone/ManagerPhoneSheet';
import { DOCK_BADGE_CLASS, DOCK_BUTTON_CLASS, PhoneButton } from '../phone/PhoneButton';
import { ClubhouseCampusView } from '../clubhouse/ClubhouseCampusView';
import { MatchdayLockerTunnelView } from '../clubhouse/MatchdayLockerTunnelView';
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
import {
  evaluateBigMatchSpotlight,
  formatSpotlightSkipStopMessage,
  shouldBlockSkipForSpotlight,
} from '../../engine/bigMatchSpotlightEngine';
import { resolveOpponentMatchdayRoster } from '../../engine/opponentMatchdayRoster';
import { StandingsTable } from './StandingsTable';
import { MonthlyAwardsHistoryCard } from './MonthlyAwardsHistoryCard';
import { SeasonTransferHistoryCard } from './SeasonTransferHistoryCard';
import { PostMatchTacticsReportCard } from '../tactics/PostMatchTacticsReportCard';
import { formatMatchEventMinute } from '../../utils/matchMinute';
import { CUT_OFF_MATCH_NOTE, isLeagueMatch, matchStageTitle } from '../../utils/matchStage';
import { josa } from '../../utils/josa';
import { findStoredMatchReport, isReportForMatch } from '../../utils/tacticsReportMatch';
import { TAB_SLIDE_CLASS, type TabSlideDir } from '../../hooks/useDirectionalTab';

type SeasonTab = 'match' | 'cup' | 'squad' | 'clubhouse' | 'standings' | 'transfer';
const SEASON_TAB_ORDER: readonly SeasonTab[] = ['match', 'cup', 'squad', 'clubhouse', 'standings', 'transfer'];
type RecordSubTab = 'goals' | 'assists' | 'cleanSheets' | 'rating';
type SkipFlowState = 'idle' | 'running' | 'paused_for_transfer' | 'prompt_resume';
type LiveAutoResumeReason = 'cup' | 'live_match' | 'transfer' | 'injury';

const LIVE_AUTO_RESUME_COPY: Record<
  LiveAutoResumeReason,
  { title: string; subtitle: string }
> = {
  cup: {
    title: '컵대회 경기 종료',
    subtitle: '자동진행을 이어 갈까요?',
  },
  live_match: {
    title: '2D 경기 종료',
    subtitle: '자동진행을 이어 갈까요?',
  },
  transfer: {
    title: '이적시장 종료',
    subtitle: '스쿼드를 더 볼까요, 바로 이어 갈까요?',
  },
  injury: {
    title: '부상 확인 끝',
    subtitle: '라인업을 더 볼까요, 바로 이어 갈까요?',
  },
};

export function SeasonDashboard() {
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
    changeFormation,
    autoOptimizeLineup,
    swapSquadPositions,
    setNextMatchTactic,
    startLiveMatch,
    startSoloStreamMatch,
    enterLiveBroadcastFromStream,
    cancelSoloStreamMatch,
    commitLiveMatch,
    simulateSingleMatchInstant,
    markCupCelebrated,
    markNewsRead,
    setPlayerIndividualRole,
    setFocalPoint,
    setSetPieceTaker,
    setSubstitutionPolicy,
    resetPlayerTactics,
    setTeamStyleAxis,
    resetTeamStyle,
  } = useGame();

  const [walkinMode, setWalkinMode] = useState<MatchdayWalkinMode>(() =>
    loadMatchdayWalkinMode(),
  );
  const [matchdayRoomOpen, setMatchdayRoomOpen] = useState<boolean>(false);
  const [tabView, setTabView] = useState<{ tab: SeasonTab; dir: TabSlideDir }>({
    tab: 'match',
    dir: 'fade',
  });
  const activeTab = tabView.tab;
  const tabPanelClass = TAB_SLIDE_CLASS[tabView.dir];
  const [squadInitialTab, setSquadInitialTab] =
    useState<SquadRightPanelTab>('tactics');
  // counts the buttons that ask for one of its panels, so the same one works a second time
  const [squadOpenSeq, setSquadOpenSeq] = useState(0);
  const revealSquadPanel = useRevealSquadPanel();
  // v15.6 the first-kickoff steps move on once the line-up has been looked at
  const [sawTactics, setSawTactics] = useState(false);
  const setActiveTab = useCallback(
    (next: SeasonTab) => {
      setTabView((prev) => {
        if (prev.tab === next) return prev;
        const from = SEASON_TAB_ORDER.indexOf(prev.tab);
        const to = SEASON_TAB_ORDER.indexOf(next);
        return { tab: next, dir: to > from ? 'right' : 'left' };
      });
      if (next === 'squad') setSawTactics(true);
      setBlockingModalFlags({ leagueTransferTabActive: next === 'transfer' });
    },
    [setBlockingModalFlags],
  );
  const openSquadAtRightTab = useCallback(
    (tab: SquadRightPanelTab) => {
      setSquadInitialTab(tab);
      setSquadOpenSeq((n) => n + 1);
      setActiveTab('squad');
      if (tab !== 'tactics') revealSquadPanel();
    },
    [setActiveTab, revealSquadPanel],
  );
  const [newsModalOpen, setNewsModalOpen] = useState(false);
  const [trophyCabinetOpen, setTrophyCabinetOpen] = useState(false);
  const [alwaysFaOpen, setAlwaysFaOpen] = useState(false);
  const [phoneTarget, setPhoneTarget] = useState<PhoneTarget | null>(null);
  const [liveOddsOpen, setLiveOddsOpen] = useState(false);
  const liveTrophyItems = useMemo(() => buildLiveTrophyCabinet(state), [state]);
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
  const [recordTab, setRecordTab] = useState<RecordSubTab>('goals');
  const [skipFlowState, setSkipFlowStateRaw] = useState<SkipFlowState>('idle');
  const setSkipFlowState = useCallback(
    (next: SkipFlowState) => {
      setSkipFlowStateRaw(next);
      setBlockingModalFlags({
        leagueFastSimRunning: next === 'running',
        leagueSkipResumePromptOpen: next === 'prompt_resume',
      });
    },
    [setBlockingModalFlags],
  );
  const quickSkipModalOpen = Boolean(blockingModalFlags.leagueQuickSkipOpen);
  const setQuickSkipModalOpen = useCallback(
    (open: boolean) => {
      setBlockingModalFlags({ leagueQuickSkipOpen: open });
    },
    [setBlockingModalFlags],
  );
  const [standingsLeagueId, setStandingsLeagueId] = useState<LeagueId | null>(
    null,
  );
  const [inspectedPlayer, setInspectedPlayer] = useState<{
    playerId: string;
    fallbackStats?: PlayerSeasonStats | null;
    overrideContext?: import('./OpponentPitchView').OpponentPlayerInspectContext | null;
  } | null>(null);
  const [inspectedMatch, setInspectedMatch] = useState<MatchResult | null>(null);
  const [inspectedClub, setInspectedClub] = useState<{
    club: Club;
    leagueId?: LeagueId;
  } | null>(null);

  // Solo Live Scoreboard Auto-Advance state (5s / 7s / 9s)
  const [liveAutoActive, setLiveAutoActive] = useState(false);
  const [liveAutoUserPaused, setLiveAutoUserPaused] = useState(false);
  const [liveAutoDurationMs, setLiveAutoDurationMs] =
    useState<SoloLiveDurationMs>(5000);
  const liveAutoCupPromptOpen = Boolean(
    blockingModalFlags.liveAutoCupPromptOpen,
  );
  const setLiveAutoCupPromptOpen = useCallback(
    (open: boolean) => {
      setBlockingModalFlags({ liveAutoCupPromptOpen: open });
    },
    [setBlockingModalFlags],
  );
  const [liveAutoResumePrompt, setLiveAutoResumePromptRaw] =
    useState<LiveAutoResumeReason | null>(null);
  const setLiveAutoResumePrompt = useCallback(
    (reason: LiveAutoResumeReason | null) => {
      setLiveAutoResumePromptRaw(reason);
      setBlockingModalFlags({ liveAutoResumePromptOpen: reason !== null });
    },
    [setBlockingModalFlags],
  );
  const [liveAutoIntermissionMs, setLiveAutoIntermissionMs] = useState<
    number | null
  >(null);
  // v12.88 one tap on 연속 스킵 used to start simulating at once: confirm first
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);
  // v12.88 phone: the kickoff buttons sit ~1.5 screens down; a floating bar shows them while
  // they are still below the viewport (hidden once they scroll into view or above it)
  const [primaryCtaEl, setPrimaryCtaEl] = useState<HTMLDivElement | null>(null);
  const [primaryCtaBelowView, setPrimaryCtaBelowView] = useState(false);
  const [spotlightStopNotice, setSpotlightStopNotice] = useState<{
    message: string;
    matchKey: string;
  } | null>(null);
  const liveAutoNeedsPromptRef = useRef<LiveAutoResumeReason | null>(null);
  const prevTransferOpenRef = useRef<boolean>(false);

  const season = state.season;

  const clubsById = useMemo(() => {
    const map: Record<string, Club> = {};
    if (season) {
      for (const c of season.clubs) map[c.id] = c;
    }
    return map;
  }, [season]);

  // Active uncommitted live-stream match stored in liveHalftime (enables mid-match 2D jump-in!)
  const streamHalftime = season?.liveHalftime?.streamAutoMode
    ? season.liveHalftime
    : null;
  const liveTickerPlaying = Boolean(streamHalftime);

  const liveAutoMatch = useMemo(() => {
    if (!streamHalftime?.fullMatchResult) return null;
    const label =
      streamHalftime.competitionLabel || `리그 ${streamHalftime.round}R`;
    return matchResultToCastMatch(
      streamHalftime.fullMatchResult,
      label,
      USER_CLUB_ID,
    );
  }, [streamHalftime]);

  // Sync global soloTickerPlaying flag & clean up on unmount
  useEffect(() => {
    setSoloTickerPlaying(liveTickerPlaying);
  }, [liveTickerPlaying, setSoloTickerPlaying]);

  useEffect(() => {
    return () => {
      setSoloTickerPlaying(false);
    };
  }, [setSoloTickerPlaying]);

  // Unified skip flow: detect transfer market closing after auto-pause → show resume prompt
  const isTransferOpen = Boolean(season?.transferMarket.isOpen);
  useEffect(() => {
    const wasOpen = prevTransferOpenRef.current;
    if (wasOpen && !isTransferOpen && skipFlowState === 'paused_for_transfer') {
      const t = window.setTimeout(() => {
        prevTransferOpenRef.current = isTransferOpen;
        setSkipFlowState('prompt_resume');
      }, 0);
      return () => window.clearTimeout(t);
    }
    prevTransferOpenRef.current = isTransferOpen;
  }, [isTransferOpen, skipFlowState, setSkipFlowState]);

  const pendingCupStage = season?.cup?.pendingStage ?? null;
  const pendingCupNode =
    season?.cup && pendingCupStage
      ? findUserCupMatch(season.cup, pendingCupStage, USER_CLUB_ID)
      : null;

  const nextRoundNumber = (season?.currentRound ?? 0) + 1;
  const nextLeagueFixture = useMemo(
    () =>
      season
        ? season.fixtures.find(
            (f) =>
              f.round === nextRoundNumber &&
              (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
          ) ?? null
        : null,
    [season, nextRoundNumber],
  );
  const isNextCupMatch = Boolean(pendingCupNode && season?.cup && pendingCupStage);
  const nextOpponent = isNextCupMatch && pendingCupNode
    ? (clubsById[
        pendingCupNode.homeTeamId === USER_CLUB_ID
          ? pendingCupNode.awayTeamId
          : pendingCupNode.homeTeamId
      ] ?? null)
    : nextLeagueFixture
      ? (clubsById[
          nextLeagueFixture.homeTeamId === USER_CLUB_ID
            ? nextLeagueFixture.awayTeamId
            : nextLeagueFixture.homeTeamId
        ] ?? null)
      : null;
  const isNextHome = isNextCupMatch && pendingCupNode
    ? pendingCupNode.homeTeamId === USER_CLUB_ID
    : Boolean(nextLeagueFixture?.homeTeamId === USER_CLUB_ID);
  // the domestic cup final is on neutral ground
  const isNextCupFinal = isNextCupMatch && pendingCupStage === 'final';

  const nextOpponentRoster = useMemo(
    () => {
      if (!season || !nextOpponent) return [];
      const matchday = resolveOpponentMatchdayRoster({
        season,
        competition: isNextCupMatch ? 'cup' : 'league',
        club: nextOpponent,
        userStarters: state.starters,
        userBench: state.bench,
      });
      if (matchday.length > 0) return matchday;
      return resolveClubRoster({
        clubId: nextOpponent.id,
        club: nextOpponent,
        leagueId: season.leagueId,
        season,
        userStarters: state.starters,
        userBench: state.bench,
      });
    },
    [season, nextOpponent, isNextCupMatch, state.starters, state.bench],
  );

  const nextMatchSpotlight = useMemo<BigMatchSpotlightInfo | null>(
    () =>
      season && nextOpponent
        ? evaluateBigMatchSpotlight({
            season,
            dynasty: state.dynasty,
            userSquad: [...state.starters, ...state.bench],
            opponentClub: nextOpponent,
            // the same roster the store's skip gate reads, so a mandatory match is called the same way
            opponentRoster: season.aiRosters[nextOpponent.id] ?? [],
            competition: isNextCupMatch ? 'cup' : 'league',
            round: isNextCupMatch ? season.currentRound : nextRoundNumber,
            cupStage: isNextCupMatch ? (pendingCupStage ?? null) : null,
            isStoryMode: Boolean(state.storyMode),
          })
        : null,
    [
      season,
      nextOpponent,
      state.dynasty,
      state.starters,
      state.bench,
      isNextCupMatch,
      nextRoundNumber,
      pendingCupStage,
      state.storyMode,
    ],
  );

  const isNextMatchMandatoryLive2D = shouldBlockSkipForSpotlight(
    nextMatchSpotlight,
    { isStoryMode: Boolean(state.storyMode) },
  );
  const handleEnterSeason2DMatch = () => {
    if (
      nextOpponent &&
      shouldUseMatchdayWalkin({
        mode: walkinMode,
        isSpotlight: Boolean(nextMatchSpotlight),
        isKnockoutOrCup: isNextCupMatch,
        isStoryMode: Boolean(state.storyMode),
        isMultiplayer: false,
      })
    ) {
      setMatchdayRoomOpen(true);
      return;
    }
    startLiveMatch();
  };
  const currentMatchKey = `${isNextCupMatch ? `cup:${pendingCupStage}` : `league:${nextRoundNumber}`}:${nextOpponent?.id ?? ''}`;
  const activeSpotlightStopNotice =
    spotlightStopNotice && spotlightStopNotice.matchKey === currentMatchKey
      ? spotlightStopNotice.message
      : null;

  const hasPendingFfpNotice = Boolean(
    season?.pendingFfpOpeningNotice &&
      season.budgetState &&
      season.budgetState.ffpTier >= 1,
  );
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
  const uncelebratedCupWin = Boolean(
    season?.cup?.completed &&
      didUserWinCup(season.cup, USER_CLUB_ID) &&
      !season.cupChampionCelebrated,
  );
  const hasActive2DBroadcast = Boolean(
    season?.liveHalftime && !season.liveHalftime.streamAutoMode,
  );

  // Remember when transfer market or injury alert interrupts live auto-advance so we ask [이어서 자동진행 / 일시정지] after
  // (Interviews intentionally do NOT set this ref — they auto-resume smoothly!)
  useEffect(() => {
    if (!liveAutoActive) return;
    if (isTransferOpen || hasPendingStaffCoach) {
      liveAutoNeedsPromptRef.current = 'transfer';
    } else if (hasPendingInjury) {
      liveAutoNeedsPromptRef.current = 'injury';
    }
  }, [liveAutoActive, isTransferOpen, hasPendingStaffCoach, hasPendingInjury]);

  const launchNextLiveAutoMatch = useCallback(
    (allowCup = false) => {
      if (!season || state.phase !== 'season') return;
      if (season.currentRound >= season.totalRounds && !pendingCupNode) {
        setLiveAutoActive(false);
        return;
      }
      if (isNextMatchMandatoryLive2D && nextMatchSpotlight) {
        liveAutoNeedsPromptRef.current = null;
        setLiveAutoActive(false);
        setLiveAutoUserPaused(false);
        setLiveAutoIntermissionMs(null);
        setLiveAutoCupPromptOpen(false);
        setActiveTab('match');
        setSpotlightStopNotice({
          message: formatSpotlightSkipStopMessage(nextMatchSpotlight),
          matchKey: currentMatchKey,
        });
        return;
      }
      if (pendingCupNode && !allowCup) {
        setLiveAutoCupPromptOpen(true);
        return;
      }
      startSoloStreamMatch();
    },
    [
      season,
      state.phase,
      pendingCupNode,
      isNextMatchMandatoryLive2D,
      nextMatchSpotlight,
      currentMatchKey,
      startSoloStreamMatch,
      setLiveAutoCupPromptOpen,
      setActiveTab,
    ],
  );

  const handleLiveAutoMatchDone = useCallback(() => {
    // Commit the streamed match result now → updates standings/stats/events/injuries/transfers with zero spoilers
    setSoloTickerPlaying(false);
    commitLiveMatch();
    setLiveAutoIntermissionMs(SOLO_LIVE_INTERMISSION_MS);
  }, [commitLiveMatch, setSoloTickerPlaying]);

  const handleEnterLive2DFromStream = useCallback(
    (minute: number, inPenalties: boolean) => {
      liveAutoNeedsPromptRef.current =
        streamHalftime?.competition === 'cup' ? 'cup' : 'live_match';
      setLiveAutoIntermissionMs(null);
      setLiveAutoUserPaused(false);
      enterLiveBroadcastFromStream(minute, inPenalties);
    },
    [streamHalftime?.competition, enterLiveBroadcastFromStream],
  );

  const tacticSignature = `${state.formation}|${season?.defaultTactic ?? ''}|${season?.nextMatchTactic ?? ''}|${state.starters.map((p) => p?.id ?? '').join(',')}|${state.bench.map((p) => p?.id ?? '').join(',')}`;
  const {
    tacticEditMode,
    tacticNoticeLabel,
    startTacticEdit,
    confirmTacticEdit,
    markTacticModified,
    resetTacticEdit,
  } = useSoloTacticEditSession({
    tacticSignature,
    liveAutoActive,
    matchScopeKey: streamHalftime?.fixtureId ?? `gap:${season?.currentRound ?? 0}`,
  });

  const handleStartLiveTacticEdit = useCallback(() => {
    startTacticEdit();
    if (liveTickerPlaying) {
      // Mid-match: MatchDayTacticsRoom still reflects the running match, so switch to Squad tab
      setActiveTab('squad');
    } else if (activeTab !== 'match' && activeTab !== 'squad') {
      // Between-match 3s intermission: show MatchDayTacticsRoom with the upcoming opponent & 5-zone matchup
      setActiveTab('match');
    }
  }, [startTacticEdit, liveTickerPlaying, activeTab, setActiveTab]);

  const handleConfirmLiveTacticEdit = useCallback(() => {
    confirmTacticEdit();
    setLiveAutoUserPaused(false);
    if (liveAutoActive && !liveTickerPlaying) {
      // Launch the upcoming match right away with the newly confirmed tactics
      setLiveAutoIntermissionMs(0);
    }
  }, [confirmTacticEdit, liveAutoActive, liveTickerPlaying]);

  const handleIntermissionTacticTouch = useCallback(() => {
    if (!liveAutoActive || liveTickerPlaying || tacticEditMode) return;
    // Keep at least 2.2s remaining so rapid adjustments aren't cut off mid-click, and confirm next-match application
    setLiveAutoIntermissionMs((prev) =>
      prev === null ? SOLO_LIVE_INTERMISSION_MS : Math.max(prev, 2200),
    );
    markTacticModified();
  }, [liveAutoActive, liveTickerPlaying, tacticEditMode, markTacticModified]);

  useEffect(() => {
    let scrollTimer: number | null = null;
    const handleGoToTactics = () => {
      if (liveAutoActive) {
        startTacticEdit();
        setLiveAutoUserPaused(true);
      }
      setActiveTab('squad');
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
  }, [liveAutoActive, startTacticEdit, setActiveTab]);

  const stopLiveAuto = useCallback(() => {
    liveAutoNeedsPromptRef.current = null;
    resetTacticEdit();
    setLiveAutoActive(false);
    setLiveAutoUserPaused(false);
    setLiveAutoCupPromptOpen(false);
    setLiveAutoResumePrompt(null);
    setLiveAutoIntermissionMs(null);
    cancelSoloStreamMatch();
    setSoloTickerPlaying(false);
  }, [
    cancelSoloStreamMatch,
    setSoloTickerPlaying,
    resetTacticEdit,
    setLiveAutoCupPromptOpen,
    setLiveAutoResumePrompt,
  ]);

  // Schedule next live auto-advance match (or ask resume confirmation after cup/2D/transfer/injury)
  const liveAutoBlockedByEvent =
    activeBlockingModal !== null ||
    hasPendingFfpNotice ||
    hasPendingStaffCoach ||
    isTransferOpen ||
    hasPendingInjury ||
    hasPendingAwakening ||
    hasPendingPremonition ||
    hasPendingAdaptation ||
    hasPendingEvent ||
    uncelebratedCupWin ||
    hasActive2DBroadcast ||
    tacticEditMode ||
    liveAutoCupPromptOpen ||
    liveAutoResumePrompt !== null;

  const handleStartIntermissionNow = useCallback(() => {
    if (
      !liveAutoActive ||
      liveTickerPlaying ||
      tacticEditMode ||
      liveAutoBlockedByEvent
    ) {
      return;
    }
    setLiveAutoUserPaused(false);
    setLiveAutoIntermissionMs(0);
  }, [liveAutoActive, liveTickerPlaying, tacticEditMode, liveAutoBlockedByEvent]);

  useEffect(() => {
    if (
      !season ||
      state.phase !== 'season' ||
      !liveAutoActive ||
      liveAutoUserPaused ||
      liveTickerPlaying ||
      liveAutoBlockedByEvent
    ) {
      return;
    }
    if (season.currentRound >= season.totalRounds && !pendingCupNode) {
      const stopT = window.setTimeout(() => {
        liveAutoNeedsPromptRef.current = null;
        setLiveAutoIntermissionMs(null);
        setLiveAutoActive(false);
      }, 0);
      return () => window.clearTimeout(stopT);
    }
    // v12.20.0: Halt live auto-advance immediately before any mandatory Live 2D Big Match Spotlight
    if (isNextMatchMandatoryLive2D && nextMatchSpotlight) {
      const spotlightStopT = window.setTimeout(() => {
        liveAutoNeedsPromptRef.current = null;
        setLiveAutoIntermissionMs(null);
        setLiveAutoActive(false);
        setLiveAutoUserPaused(false);
        setLiveAutoCupPromptOpen(false);
        setActiveTab('match');
        setSpotlightStopNotice({
          message: formatSpotlightSkipStopMessage(nextMatchSpotlight),
          matchKey: currentMatchKey,
        });
      }, 0);
      return () => window.clearTimeout(spotlightStopT);
    }
    // After direct cup/2D play, transfer window, or injury handling, ask user whether to continue or stay paused
    if (liveAutoNeedsPromptRef.current !== null) {
      const reason = liveAutoNeedsPromptRef.current;
      const promptT = window.setTimeout(() => {
        liveAutoNeedsPromptRef.current = null;
        setLiveAutoIntermissionMs(null);
        setLiveAutoResumePrompt(reason);
      }, 80);
      return () => window.clearTimeout(promptT);
    }
    if (pendingCupNode) {
      const cupT = window.setTimeout(() => {
        setLiveAutoIntermissionMs(null);
        setLiveAutoCupPromptOpen(true);
      }, 120);
      return () => window.clearTimeout(cupT);
    }
    if (liveAutoIntermissionMs === null) {
      const initT = window.setTimeout(() => {
        setLiveAutoIntermissionMs(SOLO_LIVE_INTERMISSION_MS);
      }, 0);
      return () => window.clearTimeout(initT);
    }
    if (liveAutoIntermissionMs <= 0) {
      const launchT = window.setTimeout(() => {
        setLiveAutoIntermissionMs(null);
        launchNextLiveAutoMatch(false);
      }, 0);
      return () => window.clearTimeout(launchT);
    }
    const tickT = window.setTimeout(() => {
      setLiveAutoIntermissionMs((prev) =>
        prev === null ? null : Math.max(0, prev - SOLO_LIVE_INTERMISSION_TICK_MS),
      );
    }, SOLO_LIVE_INTERMISSION_TICK_MS);
    return () => window.clearTimeout(tickT);
  }, [
    season,
    state.phase,
    liveAutoActive,
    liveAutoUserPaused,
    liveTickerPlaying,
    liveAutoBlockedByEvent,
    liveAutoIntermissionMs,
    pendingCupNode,
    isNextMatchMandatoryLive2D,
    nextMatchSpotlight,
    currentMatchKey,
    launchNextLiveAutoMatch,
    setLiveAutoResumePrompt,
    setLiveAutoCupPromptOpen,
    setActiveTab,
  ]);

  // v12.91 every hook stays above the early return below (a hook after it crashes the screen)
  useEffect(() => {
    if (!primaryCtaEl || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => {
      setPrimaryCtaBelowView(!entry.isIntersecting && entry.boundingClientRect.top > 0);
    });
    io.observe(primaryCtaEl);
    return () => io.disconnect();
  }, [primaryCtaEl]);

  if (!season) return null;

  const displayStandings = season.standings;
  const displayRound = season.currentRound;
  const displayLastMatch = season.lastUserMatch;

  const league = getLeagueById(season.leagueId);
  const viewedLeagueId: LeagueId = standingsLeagueId ?? season.leagueId;
  const viewedLeagueMeta = getLeagueById(viewedLeagueId);
  const isViewingUserLeague = viewedLeagueId === season.leagueId;
  const viewedBgLeague = !isViewingUserLeague
    ? season.otherLeagues?.[viewedLeagueId]
    : undefined;
  const viewedClubsById: Record<string, Club> = isViewingUserLeague
    ? clubsById
    : Object.fromEntries(
        (viewedBgLeague?.clubs ?? viewedLeagueMeta.clubs).map((c) => [c.id, c]),
      );
  const viewedStandings = isViewingUserLeague
    ? displayStandings
    : viewedBgLeague?.standings ?? [];

  const userRank = getUserRank(displayStandings, USER_CLUB_ID);
  const userRow = displayStandings.find((r) => r.teamId === USER_CLUB_ID);
  const inUclZone = userRank <= 4;
  // v15.7 what my last league match did to the table: a mark by the rank, a line in its result window
  const leagueRankMove =
    season.lastLeagueRankMove?.round === season.currentRound
      ? describeLeagueRank(season.standings, season.lastLeagueRankMove.from)
      : null;

  const nextTransferRound = getNextTransferWindowRound(
    season.currentRound,
    season.transferWindows,
    season.transferMarket.completedWindows,
    season.totalRounds,
  );

  const viewedStatsMap = isViewingUserLeague
    ? season.allPlayerStats
    : (viewedBgLeague?.playerStats ?? {});
  const viewedRoundForMin = isViewingUserLeague
    ? displayRound
    : (viewedBgLeague?.currentRound ?? 0);
  const allStatsList = Object.values(viewedStatsMap).filter(
    (s) => s.appearances > 0,
  );
  const activeLeaderboard = [...allStatsList]
    .filter((s) =>
      recordTab === 'goals'
        ? s.goals > 0
        : recordTab === 'assists'
          ? s.assists > 0
          : recordTab === 'cleanSheets'
            ? (s.position === 'GK' || s.position === 'DF') && s.cleanSheets > 0
            : s.appearances >= Math.max(1, Math.floor(viewedRoundForMin * 0.4)),
    )
    .sort((a, b) => {
      if (recordTab === 'goals') return b.goals - a.goals || b.assists - a.assists;
      if (recordTab === 'assists') return b.assists - a.assists || b.goals - a.goals;
      if (recordTab === 'cleanSheets') return b.cleanSheets - a.cleanSheets || b.avgRating - a.avgRating;
      return b.avgRating - a.avgRating || b.momCount - a.momCount;
    })
    .slice(0, 10);

  const handleStartUnifiedSkip = () => {
    if (isNextMatchMandatoryLive2D && nextMatchSpotlight) {
      setSpotlightStopNotice({
        message: formatSpotlightSkipStopMessage(nextMatchSpotlight),
        matchKey: currentMatchKey,
      });
      return;
    }
    setSkipConfirmOpen(true);
  };

  const confirmUnifiedSkip = () => {
    setSkipConfirmOpen(false);
    stopLiveAuto();
    setSkipFlowState('running');
  };

  const handleStartLiveAuto = () => {
    if (isNextMatchMandatoryLive2D && nextMatchSpotlight) {
      setSpotlightStopNotice({
        message: formatSpotlightSkipStopMessage(nextMatchSpotlight),
        matchKey: currentMatchKey,
      });
      return;
    }
    setSkipFlowState('idle');
    setLiveAutoIntermissionMs(null);
    setLiveAutoActive(true);
    setLiveAutoUserPaused(false);
    setActiveTab('match');
    // v12.88 on a phone the live scoreboard strip is at the top of the page: bring it into view
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (pendingCupNode && !liveAutoBlockedByEvent) {
      setLiveAutoCupPromptOpen(true);
    } else if (!liveAutoBlockedByEvent) {
      launchNextLiveAutoMatch(false);
    }
  };

  const handlePlayNextRound = () => {
    setSpotlightStopNotice(null);
    if (liveAutoActive && isNextCupMatch && liveAutoUserPaused) {
      liveAutoNeedsPromptRef.current = 'cup';
      setLiveAutoIntermissionMs(null);
      setLiveAutoUserPaused(false);
      handleEnterSeason2DMatch();
    } else {
      stopLiveAuto();
      handleEnterSeason2DMatch();
    }
  };

  const handleSingleMatchSkip = () => {
    if (activeBlockingModal !== null) return;
    if (isNextMatchMandatoryLive2D && nextMatchSpotlight) {
      setSpotlightStopNotice({
        message: formatSpotlightSkipStopMessage(nextMatchSpotlight),
        matchKey: currentMatchKey,
      });
      return;
    }
    stopLiveAuto();
    setQuickSkipModalOpen(true);
    simulateSingleMatchInstant();
  };

  const progressPct = Math.round(
    (displayRound / season.totalRounds) * 100,
  );

  const liveAutoPauseReason =
    !liveAutoActive || liveTickerPlaying
      ? null
      : hasActive2DBroadcast
        ? '2D 경기 진행 중'
        : quickSkipModalOpen
          ? '경기 결과 확인 중'
          : uncelebratedCupWin
            ? '컵 우승'
            : hasPendingFfpNotice
              ? 'FFP 통지'
              : hasPendingAwakening
                ? '선수 각성'
                : hasPendingPremonition
                  ? '각성 전조'
                  : hasPendingInjury
                    ? '부상 알림'
                    : hasPendingEvent
                      ? '감독 이벤트'
                      : hasPendingAdaptation
                        ? '전술 읽힘 경고'
                        : hasPendingStaffCoach
                          ? '수석코치 선임'
                          : isTransferOpen
                            ? '이적시장 열림'
                            : liveAutoCupPromptOpen
                              ? '컵 경기 차례'
                              : liveAutoResumePrompt !== null
                                ? '이어 갈지 선택'
                                : null;

  const isLiveAutoIntermission = Boolean(
    liveAutoActive &&
      !liveTickerPlaying &&
      !liveAutoPauseReason &&
      nextOpponent &&
      skipFlowState !== 'running',
  );

  const nextOpponentRank = nextOpponent
    ? getUserRank(displayStandings, nextOpponent.id)
    : 99;
  const isStoryBigMatch = Boolean(
    state.storyMode &&
      nextOpponent &&
      state.storyMode.bigMatchClubIds.includes(nextOpponent.id),
  );
  const nextOpponentOvr = nextOpponent
    ? Math.round((nextOpponent.att + nextOpponent.mid + nextOpponent.def) / 3)
    : 0;
  // Before our first league match the table is alphabetical, so a rank says nothing yet
  const nextOpponentIsTopFour =
    Boolean(nextOpponent) && (userRow?.played ?? 0) > 0 && nextOpponentRank <= 4;
  const isImportantNextMatch = Boolean(
    isNextCupMatch ||
      isStoryBigMatch ||
      nextOpponentIsTopFour ||
      (nextOpponent && nextOpponentOvr >= 84),
  );
  const importantNextMatchBadge = isNextCupMatch
    ? '컵 경기'
    : isStoryBigMatch
      ? '빅매치'
      : nextOpponentIsTopFour
        ? userRank <= 4
          ? `상위권 맞대결 (${userRank}위 vs ${nextOpponentRank}위)`
          : `상위권 팀 상대 (${nextOpponentRank}위)`
        : nextOpponent && nextOpponentOvr >= 84
          ? `강팀 상대 (OVR ${nextOpponentOvr})`
          : null;

  // Lock bottom MatchDayTacticsRoom while a match is actively streaming or fast-skipping,
  // but unlock it during the 3-second intermission so players can immediately adjust tactics for the upcoming match!
  const isAutoSimBottomLocked =
    skipFlowState === 'running' ||
    liveTickerPlaying ||
    (liveAutoActive && !isLiveAutoIntermission);

  const controlsBlocked =
    activeBlockingModal !== null ||
    hasPendingFfpNotice ||
    hasPendingStaffCoach ||
    hasPendingAwakening ||
    hasPendingPremonition ||
    season.transferMarket.isOpen ||
    Boolean(season.liveHalftime) ||
    liveAutoActive ||
    skipFlowState === 'running' ||
    quickSkipModalOpen ||
    liveTickerPlaying;

  const activePremonitionCount = Object.keys(
    season.awakeningPremonitions ?? {},
  ).length;
  const showClubhouseTab = !state.storyMode;
  const clubhouseEncourageReady = canEncourageThisRound(
    season.clubhouseState,
    getClubhouseEffectiveRound(state),
  );

  const navTabs: {
    id: SeasonTab;
    label: string;
    mobileLabel: string;
    icon: React.ReactNode;
    badge?: string;
  }[] = [
    {
      id: 'match',
      label: '경기장/일정',
      mobileLabel: '경기',
      icon: <Play className="w-3.5 h-3.5" />,
      badge: isNextCupMatch ? '컵 경기' : undefined,
    },
    {
      id: 'cup',
      label: season.cup?.meta.koreanName ?? '자국 컵',
      mobileLabel: '컵',
      icon: <Award className="w-3.5 h-3.5" />,
      badge: isNextCupMatch ? '다음 경기' : undefined,
    },
    {
      id: 'squad',
      label: '스쿼드/전술',
      mobileLabel: '전술',
      icon: <Users className="w-3.5 h-3.5" />,
      badge: activePremonitionCount > 0 ? '⚡' : undefined,
    },
    ...(showClubhouseTab
      ? [
          {
            id: 'clubhouse' as const,
            label: '클럽하우스',
            mobileLabel: '클럽',
            icon: <Building2 className="w-3.5 h-3.5" />,
            badge: clubhouseEncourageReady ? '!' : undefined,
          },
        ]
      : []),
    {
      id: 'standings',
      label: '순위/기록',
      mobileLabel: '순위',
      icon: <Trophy className="w-3.5 h-3.5" />,
    },
    {
      id: 'transfer',
      label: '이적시장',
      mobileLabel: '이적',
      icon: <ArrowLeftRight className="w-3.5 h-3.5" />,
      badge: season.transferMarket.isOpen ? '열림' : undefined,
    },
  ];

  // v15.6 the next things to do; nothing while a match or a window has the screen
  const todos =
    controlsBlocked || state.storyMode || season.currentRound >= season.totalRounds
      ? []
      : listSeasonTodos({
          starters: state.starters,
          bench: state.bench,
          conditions: season.playerConditions,
          focusedCount: season.focusedDevelopmentPlayerIds?.length ?? 0,
          awakened: season.awakenedPlayers,
          inbox: season.managerInbox,
          firstKickoff: season.currentRound === 0 && (season.seasonNumber ?? 1) === 1 && legacyState.hallOfFame.length === 0,
          sawTactics,
          onMatchTab: activeTab === 'match',
        });
  const handleTodo = (id: SeasonTodoId) => {
    if (id === 'first_match') setActiveTab('match');
    else if (id === 'training') openSquadAtRightTab('training');
    else if (id === 'reply_phone') setPhoneTarget({ tab: 'messages' });
    else {
      openSquadAtRightTab('tactics');
      // the first look promises the tactics too: stop above them, not at the formation
      revealSquadPanel(id === 'see_tactics' ? SQUAD_SHAPE_ID : SQUAD_PITCH_ID);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-2.5 sm:px-4 py-2.5 sm:py-5 space-y-3 sm:space-y-5">
      {state.storyMode && <StoryChecklistTracker />}
      {/* Compact Season Status + Unified Full-Width Navigation (with prominent News & Golden Trophy Cabinet) */}
      <section className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-2.5 sm:space-y-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5 max-[389px]:gap-1 sm:gap-2 lg:shrink-0">
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-white whitespace-nowrap">
              <span
                className="h-3.5 w-[3px] shrink-0 rounded-sm"
                style={{ backgroundColor: league.accentColor }}
              />
              {league.koreanName}
            </span>
            <span className="font-display text-[11px] sm:text-xs font-bold text-slate-400 tabular-nums whitespace-nowrap">
              {displayRound}/{season.totalRounds}R
            </span>
            <span
              className={`hud-chip whitespace-nowrap max-[389px]:px-1 max-[374px]:tracking-tighter sm:text-[11px] ${
                inUclZone && (userRow?.played ?? 0) > 0 ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300' : ''
              }`}
            >
              {(userRow?.played ?? 0) === 0 ? (
                // v12.88 before matchday 1 the order is alphabetical, so a rank means nothing yet
                <>개막 전 · {season.totalRounds}경기</>
              ) : (
                // one span: the chip is a flex row and would put a gap around every piece
                <span>
                  {userRank}위
                  {leagueRankMove && leagueRankMove.climbed !== 0 && (
                    <span
                      className={
                        leagueRankMove.climbed < 0 ? 'text-rose-300' : inUclZone ? 'font-extrabold text-white' : 'text-emerald-300'
                      }
                      title={leagueRankMove.place}
                    >
                      {' '}
                      {leagueRankMove.climbed > 0 ? '▲' : '▼'}
                      {Math.abs(leagueRankMove.climbed)}
                    </span>
                  )}{' '}
                  · {userRow?.points ?? 0}점 <span className="max-[389px]:hidden">(</span>
                  {userRow?.won ?? 0}승 {userRow?.drawn ?? 0}무 {userRow?.lost ?? 0}패
                  <span className="max-[389px]:hidden">)</span>
                </span>
              )}
            </span>
            {season.cup && (() => {
              // v12.88 gold only for a won cup; an exit is grey, a live run emerald
              const cupName = season.cup.meta.koreanName;
              const cupWon = season.cup.championTeamId === USER_CLUB_ID;
              const exitAt = season.cup.userEliminatedAt;
              const label = cupWon
                ? `${cupName} 우승`
                : exitAt === 'final'
                  ? `${cupName} 준우승`
                  : exitAt
                    ? `${cupName} ${getUserCupResultLabel(season.cup, USER_CLUB_ID)} 탈락`
                    : season.cup.completed
                      ? `${cupName} 탈락`
                      : `${cupName} 진행 중`;
              const tone = cupWon
                ? 'border-amber-400/30 bg-amber-500/15 text-amber-300'
                : exitAt === 'final'
                  ? 'border-line-strong bg-raised text-slate-200'
                  : exitAt || season.cup.completed
                    ? 'border-line bg-canvas text-slate-400'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
              return (
                <span className={`rounded border px-1.5 py-px text-[11px] font-bold whitespace-nowrap ${cupWon ? '' : 'max-sm:hidden'} ${tone}`}>
                  {label}
                </span>
              );
            })()}
            <InfoHelpButton
              title="경기 진행 방법"
              align="left"
              size="xs"
              className="max-sm:ml-auto"
              guideTab="match"
              guideSection="guide-match-broadcast"
              items={[
                '2D 중계: 경기를 보면서 직접 지휘합니다. 하프타임에 전술을 바꾸고 5명까지 교체합니다.',
                `라이브 자동진행: 한 경기에 ${SOLO_LIVE_SPEED_OPTIONS.map((ms) => ms / 1000).join('/')}초, 경기 사이는 ${SOLO_LIVE_INTERMISSION_MS / 1000}초입니다. 멈추면 그 경기를 2D 중계로 이어 볼 수 있습니다.`,
                '자동진행 중 [전술 수정]을 누르고 [수정 확정]하면 다음 경기부터 바뀝니다. 컵 경기, 이적시장, 부상 앞에서는 저절로 멈춥니다.',
                state.storyMode && !state.storyMode.hasUcl
                  ? (getStoryNoUclReason(state.storyMode.scenarioId) ??
                    '이번 시즌에는 챔피언스리그에 나가지 않습니다.')
                  : '리그 4위 안에 들면 36팀이 겨루는 챔피언스리그로 갑니다.',
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 gap-y-1 text-[11px] sm:text-xs text-slate-400 tabular-nums lg:justify-end">
            <span className="whitespace-nowrap" title="공격 · 중원 · 수비 전력">
              공격 <strong className="text-slate-200">{formatDecimal1(ratings.effectiveAtt)}</strong> 중원{' '}
              <strong className="text-slate-200">{formatDecimal1(ratings.effectiveMid)}</strong> 수비{' '}
              <strong className="text-slate-200">{formatDecimal1(ratings.effectiveDef)}</strong>
            </span>
            <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-300 whitespace-nowrap" title="팀 케미와 그만큼 오르내리는 전력">
              <Zap className="w-3 h-3" />
              {chemistry.total}
              <span className="max-sm:hidden">({formatSignedDelta1(chemistry.chemistryOvrBonus, '+0.0')})</span>
            </span>
            {(() => {
              const condMap = season.playerConditions;
              const teamMorale = season.managerEvents?.teamMorale ?? 0;
              const mTier = getMoraleTier(teamMorale);
              const injuredCount = [...state.starters, ...state.bench].filter(
                (p) => p && isPlayerActivelyInjured(condMap?.[p.id]),
              ).length;
              const suspendedCount = [...state.starters, ...state.bench].filter(
                (p) => p && isPlayerSuspended(condMap?.[p.id]),
              ).length;

              return (
                <>
                  <span
                    title="-5(바닥)부터 +5(최고조)까지. 기자회견, 라커룸 연설, 경기 결과에 따라 오르내립니다"
                    className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                      mTier === 'ecstatic' || mTier === 'high'
                        ? 'text-emerald-300'
                        : mTier === 'low' || mTier === 'frozen'
                          ? 'text-rose-300'
                          : 'text-slate-300'
                    }`}
                  >
                    {mTier === 'ecstatic' && (
                      <PixelStatusIcon variant="morale_high" size={11} />
                    )}
                    {mTier === 'frozen' && (
                      <PixelStatusIcon variant="morale_low" size={11} />
                    )}
                    <span className="sm:hidden">사기 {teamMorale > 0 ? `+${teamMorale}` : teamMorale}</span>
                    <span className="max-sm:hidden">팀 사기 {formatMoraleLabel(teamMorale)}</span>
                  </span>
                  {injuredCount > 0 && (
                    <span
                      title="내 팀 부상자 수"
                      className="inline-flex items-center gap-1 rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-px text-[11px] font-bold text-rose-200 whitespace-nowrap"
                    >
                      <PixelStatusIcon variant="injury" size={10} />
                      부상 {injuredCount}
                    </span>
                  )}
                  {suspendedCount > 0 && (
                    <span
                      title="퇴장으로 다음 경기에 못 나오는 선수 수"
                      className="inline-flex items-center rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-px text-[11px] font-bold text-rose-200 whitespace-nowrap"
                    >
                      정지 {suspendedCount}
                    </span>
                  )}
                </>
              );
            })()}
            {nextTransferRound !== null && (
              <span
                className="max-sm:hidden text-amber-300/90 whitespace-nowrap"
                title={`${nextTransferRound}R이 끝나면 이적시장이 열립니다`}
              >
                {season.transferWindows.filter((r) => r > 0 && r <= season.totalRounds).length > 1
                  ? '이적시장'
                  : '겨울 이적시장'}{' '}
                {nextTransferRound}R
              </span>
            )}
            {season.budgetState && (
              <span className="inline-flex items-center gap-1">
                <span
                  title={
                    season.budgetState.ffpTier >= 1
                      ? buildFfpPenaltyHelpItems(season.budgetState).join(' · ')
                      : (season.budgetState.openingGrantM ?? 0) > 0
                        ? `이적 자금 €${season.budgetState.transferCashM}M (시작할 때 개막 지원금 €${season.budgetState.openingGrantM}M + 드래프트 이월 €${season.budgetState.draftBudgetCarryover ?? 0}M)`
                        : `이적 자금 €${season.budgetState.transferCashM}M`
                  }
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[11px] font-bold whitespace-nowrap tabular-nums ${
                    season.budgetState.ffpTier === 2
                      ? 'border-rose-500/45 bg-rose-500/18 text-rose-200'
                      : season.budgetState.ffpTier === 1
                        ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  }`}
                >
                  {season.budgetState.ffpTier >= 1
                    ? formatFfpBadgeSummary(season.budgetState.ffpTier)
                    : (
                        <>
                          <span className="max-sm:hidden">자금</span>€{season.budgetState.transferCashM}M
                        </>
                      )}
                </span>
                {season.budgetState.ffpTier >= 1 && (
                  <InfoHelpButton
                    title={
                      season.budgetState.ffpTier === 2
                        ? `FFP 2단계 징계 (+${season.budgetState.excessPct}%)`
                        : `FFP 1단계 주의 (+${season.budgetState.excessPct}%)`
                    }
                    align="right"
                    size="xs"
                    guideTab="budget"
                    guideSection="guide-budget-ffp"
                    items={buildFfpPenaltyHelpItems(season.budgetState)}
                  />
                )}
              </span>
            )}
            {!state.storyMode &&
              (season.commercialDecisionLogs?.length ?? 0) > 0 && (() => {
                const pendingM = season.pendingCommercialRevenueM ?? 0;
                const logs = season.commercialDecisionLogs ?? [];
                return (
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-px text-[11px] font-bold whitespace-nowrap tabular-nums ${
                        pendingM > 0
                          ? 'border-sky-500/35 bg-sky-500/12 text-sky-200'
                          : pendingM < 0
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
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
            {season.staffCoach?.hiredCoachId && (
              <StaffCoachBadge
                coachId={season.staffCoach.hiredCoachId}
                activeTactic={activeTactic}
                compact
              />
            )}
          </div>
        </div>

        {/* Full-Width Navigation Dock: Core 5 Tabs + Prominent News & Golden Trophy Cabinet Bar */}
        {(() => {
          const showNewsTab = !state.storyMode;
          const unreadNewsCount = season.newsFeed?.unreadCount ?? 0;
          return (
            <div className="space-y-1.5">
              <nav
                aria-label="시즌 메뉴"
                className={`relative grid border-b border-line ${
                  navTabs.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
                }`}
              >
                {(() => {
                  const idx = navTabs.findIndex((t) => t.id === activeTab);
                  if (idx < 0) return null;
                  return (
                    <span
                      aria-hidden
                      className="seg-underline -bottom-px bg-emerald-400"
                      style={{
                        width: `${100 / navTabs.length}%`,
                        transform: `translateX(${idx * 100}%)`,
                      }}
                    />
                  );
                })()}
                {navTabs.map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex min-h-10 items-center justify-center gap-0.5 sm:gap-1 px-0.5 sm:px-2 py-2 text-[11px] sm:text-[13px] font-bold transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 ${
                        active
                          ? 'text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span className={`hidden md:inline-flex shrink-0 ${active ? 'text-emerald-300' : 'opacity-70'}`}>
                        {t.icon}
                      </span>
                      <span className="sm:hidden truncate">{t.mobileLabel}</span>
                      <span className="hidden sm:inline truncate">{t.label}</span>
                      {t.badge && (
                        <>
                          {/* v12.88 phone: a dot, so the badge never squeezes the tab label to "경…" */}
                          <span aria-hidden="true" className="sm:hidden h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                          <span className="hidden sm:inline-block rounded border border-amber-400/40 bg-amber-500/20 px-1 py-px text-[11px] font-extrabold leading-tight text-amber-200 shrink-0">
                            {t.badge}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </nav>

              <div
                className={`grid gap-1 sm:gap-1.5 ${showNewsTab ? 'grid-cols-5' : 'grid-cols-3'}`}
              >
                {showNewsTab && (
                  <PhoneButton
                    dock
                    disabled={controlsBlocked}
                    onOpen={() => setPhoneTarget({ tab: 'messages' })}
                  />
                )}
                {showNewsTab && (
                  <button
                    id="season-news-feed-btn"
                    type="button"
                    onClick={() => setNewsModalOpen(true)}
                    title="뉴스 · 이적 소문 · 커뮤니티 반응"
                    className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 hover:bg-sky-500/15 hover:text-sky-100 ${DOCK_BUTTON_CLASS} ${
                      unreadNewsCount > 0
                        ? 'border-sky-400/60 bg-sky-500/10 text-sky-100'
                        : 'border-sky-400/30 text-sky-200'
                    }`}
                  >
                    <Newspaper className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span className="truncate">뉴스<span className="max-sm:hidden"> · 커뮤</span></span>
                    {unreadNewsCount > 0 && (
                      <span className={`inline-flex items-center rounded bg-rose-600 px-1 py-px font-display text-[11px] font-black text-white leading-tight tabular-nums shrink-0 max-sm:rounded-full max-sm:px-1.5 max-sm:py-0 max-sm:font-sans max-sm:leading-4 ${DOCK_BADGE_CLASS}`}>
                        <span className="max-sm:hidden">N</span>{unreadNewsCount}
                      </span>
                    )}
                  </button>
                )}

                {(() => {
                  const faRemaining = Math.max(
                    0,
                    MAX_ALWAYS_FA_SIGNINGS_PER_SEASON - (season.faSigningsUsed ?? 0),
                  );
                  return (
                    <button
                      id="season-always-fa-btn"
                      type="button"
                      disabled={controlsBlocked}
                      onClick={() => setAlwaysFaOpen(true)}
                      title={`자유계약(FA) 시장 · 시즌당 ${MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}명까지`}
                      className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/[0.08] px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold text-emerald-200 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 touch-manipulation whitespace-nowrap min-w-0 tabular-nums hover:bg-emerald-500/18 hover:text-emerald-100 ${DOCK_BUTTON_CLASS}`}
                    >
                      <UserCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0 max-sm:-translate-x-1.5" />
                      <span className="truncate">FA 영입</span>
                      <span className={`rounded border border-emerald-400/40 bg-emerald-500/18 px-1 py-px font-display text-[11px] font-black text-emerald-200 leading-tight shrink-0 max-sm:border-0 max-sm:bg-transparent max-sm:text-slate-400 ${DOCK_BADGE_CLASS}`}>
                        {faRemaining}/{MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}
                      </span>
                    </button>
                  );
                })()}
                <button
                  id="season-live-odds-btn"
                  type="button"
                  onClick={() => setLiveOddsOpen(true)}
                  title="라운드별 우승 · MVP 배당"
                  className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/[0.08] px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold text-amber-200 transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 hover:bg-amber-500/18 hover:text-amber-100 ${DOCK_BUTTON_CLASS}`}
                >
                  <TrendingUp className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate"><span className="max-sm:hidden">실시간 </span>배당</span>
                </button>

                <button
                  id="season-trophy-cabinet-btn"
                  type="button"
                  onClick={handleOpenTrophyCabinet}
                  title="트로피함 열기"
                  className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer touch-manipulation whitespace-nowrap min-w-0 tabular-nums hover:bg-amber-500/25 ${DOCK_BUTTON_CLASS} ${
                    hasNewTrophies
                      ? 'border-amber-300/80 bg-amber-500/20 text-amber-100'
                      : 'border-amber-400/60 bg-amber-500/12 text-amber-100'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">트로피함</span>
                  <span className={`rounded border border-amber-300/50 bg-amber-400/15 px-1 py-px font-display text-[11px] font-black text-amber-200 leading-tight shrink-0 max-sm:border-0 max-sm:bg-transparent max-sm:text-slate-400 ${DOCK_BADGE_CLASS} ${hasNewTrophies ? 'max-sm:hidden' : ''}`}>
                    {liveTrophyItems.length}
                  </span>
                  {hasNewTrophies && (
                    <span className={`rounded bg-amber-400 px-1 py-px text-[11px] font-black text-slate-950 leading-tight shrink-0 ${DOCK_BADGE_CLASS}`}>
                      NEW
                    </span>
                  )}
                </button>
              </div>
            </div>
          );
        })()}

        <SeasonTodoLine todos={todos} onPick={handleTodo} />

        {/* Minimal Season Progress Bar */}
        <div
          className="relative h-1 sm:h-1.5 w-full rounded-full bg-slate-400/14"
          role="progressbar"
          aria-label="시즌 진행"
          aria-valuemin={0}
          aria-valuemax={season.totalRounds}
          aria-valuenow={season.currentRound}
          title={`시즌 진행 ${season.currentRound}/${season.totalRounds}R`}
        >
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
            style={{ width: `${progressPct}%` }}
          />
          {season.transferWindows
            .map((winRound, i) => ({ winRound, windowIndex: i + 1 }))
            .filter(({ winRound }) => winRound > 0 && winRound <= season.totalRounds)
            .map(({ winRound, windowIndex }, _idx, arr) => {
              const leftPct = (winRound / season.totalRounds) * 100;
              const done =
                season.transferMarket.completedWindows.includes(windowIndex);
              const label =
                arr.length === 1
                  ? `겨울 이적시장 (${winRound}R 뒤)`
                  : `제${windowIndex}차 이적시장 (${winRound}R 뒤)`;
              return (
                <div
                  key={`${windowIndex}-${winRound}`}
                  style={{ left: `${leftPct}%` }}
                  title={label}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full border-2 border-panel ${
                    done ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              );
            })}
        </div>
      </section>

      {/* Solo Live Scoreboard + Real-Time Compact Standings Strip (PC side-by-side / Mobile stacked right below) */}
      {liveAutoActive && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7">
            <SoloLiveScoreboard
              match={liveAutoMatch}
              clubsById={clubsById}
              myClubId={USER_CLUB_ID}
              durationMs={liveAutoDurationMs}
              onChangeDurationMs={setLiveAutoDurationMs}
              paused={
                liveAutoUserPaused ||
                tacticEditMode ||
                Boolean(liveAutoPauseReason)
              }
              pauseReasonLabel={
                liveAutoPauseReason ?? (tacticEditMode ? '전술 수정 중' : null)
              }
              noticeLabel={tacticNoticeLabel}
              tacticEditActive={tacticEditMode}
              onStartTacticEdit={
                liveAutoPauseReason ? undefined : handleStartLiveTacticEdit
              }
              onConfirmTacticEdit={handleConfirmLiveTacticEdit}
              onTogglePause={() => {
                if (liveAutoPauseReason || tacticEditMode) return;
                setLiveAutoUserPaused((p) => !p);
              }}
              onStop={stopLiveAuto}
              onMatchDone={handleLiveAutoMatchDone}
              onEnterLiveMatch={handleEnterLive2DFromStream}
              intermission={
                isLiveAutoIntermission
                  ? {
                      remainingMs:
                        liveAutoIntermissionMs ?? SOLO_LIVE_INTERMISSION_MS,
                      totalMs: SOLO_LIVE_INTERMISSION_MS,
                      nextRoundLabel:
                        isNextCupMatch && season.cup && pendingCupStage
                          ? `${season.cup.meta.koreanName} ${CUP_STAGE_LABELS[pendingCupStage]}`
                          : `${nextRoundNumber}라운드`,
                      nextOpponent,
                      isHome: isNextHome,
                      isNeutral: isNextCupFinal,
                      isImportantMatch: isImportantNextMatch,
                      importantBadge: importantNextMatchBadge,
                      onStartNow: handleStartIntermissionNow,
                    }
                  : null
              }
            />
          </div>
          <div className="lg:col-span-5">
            <CompactLiveStandings
              title={`${league.koreanName} 순위`}
              standings={displayStandings}
              myClubId={USER_CLUB_ID}
              variant="league"
              uclSpots={league.uclSpots}
              relegationSpots={league.relegationSpots}
              roundLabel={`${displayRound}/${season.totalRounds}R`}
              onSelectClub={(teamId) => {
                const c = clubsById[teamId];
                if (c) setInspectedClub({ club: c, leagueId: season.leagueId });
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 1: 경기장/일정 */}
      {activeTab === 'match' && (
        <div className={`relative ${tabPanelClass}`}>
          {activeSpotlightStopNotice && (
            <div
              id="spotlight-skip-stop-banner"
              role="status"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/55 bg-amber-950/35 px-3 py-2.5 text-xs font-bold text-amber-100"
            >
              <span className="min-w-0 flex-1 break-keep leading-snug">
                {activeSpotlightStopNotice}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSpotlightStopNotice(null);
                    stopLiveAuto();
                    handleEnterSeason2DMatch();
                  }}
                  disabled={controlsBlocked && !isLiveAutoIntermission}
                  className="btn-primary whitespace-nowrap min-h-9 px-3 py-1 text-[11px]"
                >
                  <Play className="w-3 h-3 fill-current" />
                  2D 중계 입장
                </button>
                <button
                  type="button"
                  onClick={() => setSpotlightStopNotice(null)}
                  aria-label="안내 닫기"
                  className="btn-ghost min-h-9 min-w-9 px-2 py-1 text-slate-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          {isAutoSimBottomLocked && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-line bg-panel px-3 py-2 text-[11px] font-bold text-slate-300">
              <span className="inline-flex min-w-0 items-center gap-1.5 break-keep sm:whitespace-nowrap">
                <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-amber-400 animate-pulse" />
                자동진행 중 · 전술과 스쿼드 잠금
              </span>
              <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                위 스코어보드에서 멈추기
              </span>
            </div>
          )}
          {!isAutoSimBottomLocked && isLiveAutoIntermission && (
            <div
              id="solo-live-intermission-tactics-banner"
              className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] font-bold ${
                tacticEditMode
                  ? 'border-amber-400/45 bg-amber-500/12 text-amber-200'
                  : 'border-sky-400/40 bg-sky-500/10 text-sky-200'
              }`}
            >
              <span className="inline-flex min-w-0 flex-1 basis-56 items-start gap-1.5 break-keep leading-snug">
                <span
                  className={`mt-1 inline-block h-2 w-2 shrink-0 rounded-full ${
                    tacticEditMode
                      ? 'bg-amber-400'
                      : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                {tacticEditMode
                  ? '카운트다운 멈춤 · 고친 전술은 다음 경기에 들어갑니다'
                  : '다음 경기 대기 중 · 전술과 선발은 아래에서 바꿉니다'}
              </span>
              {tacticEditMode ? (
                <button
                  type="button"
                  onClick={handleConfirmLiveTacticEdit}
                  className="btn-ghost whitespace-nowrap min-h-9 gap-1 rounded-md border-emerald-400/50 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/15 shrink-0"
                >
                  <Check className="w-3 h-3" />
                  수정 확정 · 바로 시작
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartLiveTacticEdit}
                  className="btn-ghost whitespace-nowrap min-h-9 gap-1 rounded-md border-sky-400/45 px-2.5 py-1 text-[11px] text-sky-100 hover:bg-sky-500/15 shrink-0"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  타이머 멈추고 전술 수정
                </button>
              )}
            </div>
          )}
          <div
            aria-disabled={isAutoSimBottomLocked}
            className={`grid grid-cols-1 gap-5 lg:grid-cols-12 transition-opacity ${
              isAutoSimBottomLocked
                ? 'pointer-events-none select-none opacity-55'
                : ''
            }`}
          >
          {/* Left: Next Match Preview & Live Controls (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {nextOpponent && (
              <MatchDayTacticsRoom
                opponent={nextOpponent}
                opponentRoster={nextOpponentRoster}
                opponentHistory={<OpponentHistoryLine opponent={nextOpponent} roster={nextOpponentRoster} />}
                isHome={isNextHome}
                neutralVenue={isNextCupFinal}
                locked={isAutoSimBottomLocked}
                headerBadge={
                  isNextCupMatch && season.cup && pendingCupStage
                    ? `${season.cup.meta.koreanName} ${CUP_STAGE_LABELS[pendingCupStage]} (단판 · 비기면 연장과 승부차기)`
                    : state.storyMode &&
                        nextOpponent &&
                        state.storyMode.bigMatchClubIds.includes(
                          nextOpponent.id,
                        )
                      ? `빅매치 · ${nextRoundNumber}라운드 (${nextOpponent.name})`
                      : `다음 경기 · ${nextRoundNumber}라운드`
                }
                headerAccent={isNextCupMatch ? 'cup' : 'league'}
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
                onSetPlayerIndividualRole={(playerId, roleId) => {
                  setPlayerIndividualRole(playerId, roleId);
                  handleIntermissionTacticTouch();
                }}
                onSetFocalPoint={(fp) => {
                  setFocalPoint(fp);
                  handleIntermissionTacticTouch();
                }}
                onSetSetPieceTaker={(kind, playerId) => {
                  setSetPieceTaker(kind, playerId);
                  handleIntermissionTacticTouch();
                }}
                onSetSubstitutionPolicy={(patch) => {
                  setSubstitutionPolicy(patch);
                  handleIntermissionTacticTouch();
                }}
                onResetPlayerTactics={() => {
                  resetPlayerTactics();
                  handleIntermissionTacticTouch();
                }}
                teamStyleControl={{
                  tweaks: state.teamStyle,
                  onSetAxis: (axis, level, tactic) => {
                    setTeamStyleAxis(axis, level, tactic);
                    handleIntermissionTacticTouch();
                  },
                  onReset: () => {
                    resetTeamStyle();
                    handleIntermissionTacticTouch();
                  },
                }}
                spotlight={nextMatchSpotlight}
                onSelectTactic={(tId) => {
                  setNextMatchTactic(tId);
                  handleIntermissionTacticTouch();
                }}
                tacticHeaderAction={
                  isNextMatchMandatoryLive2D ? undefined : <CoachVariationToggle />
                }
                onChangeFormation={(f) => {
                  changeFormation(f);
                  handleIntermissionTacticTouch();
                }}
                onSwapSquad={(a, b) => {
                  swapSquadPositions(a, b);
                  handleIntermissionTacticTouch();
                }}
                onAutoOptimize={() => {
                  autoOptimizeLineup();
                  handleIntermissionTacticTouch();
                }}
                onInspectPlayer={(p) =>
                  setInspectedPlayer({ playerId: p.id })
                }
                onClickOpponentPlayerName={(pid, ctx) =>
                  setInspectedPlayer({
                    playerId: pid,
                    overrideContext: ctx ?? null,
                  })
                }
              >
                {/* Match Actions */}
                <div className="space-y-2">
                  {isNextMatchMandatoryLive2D && (
                    <div
                      id="spotlight-mandatory-2d-lock-badge"
                      className="flex items-center gap-1.5 rounded-md border border-amber-400/45 bg-amber-950/25 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-200"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                      빅매치 · 2D로 직접 지휘
                    </div>
                  )}
                  <div ref={setPrimaryCtaEl} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <button
                      id="play-next-round-btn"
                      type="button"
                      onClick={handlePlayNextRound}
                      disabled={controlsBlocked && !isLiveAutoIntermission}
                      className="btn-primary whitespace-nowrap sm:col-span-8 w-full gap-2 px-4 py-3 text-sm"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      {isNextMatchMandatoryLive2D
                        ? '2D 중계 입장'
                        : '경기 진행 (2D 중계)'}
                    </button>

                    <button
                      id="skip-one-match-btn"
                      type="button"
                      onClick={handleSingleMatchSkip}
                      disabled={controlsBlocked || isNextMatchMandatoryLive2D}
                      title={
                        isNextMatchMandatoryLive2D
                          ? '빅매치는 건너뛸 수 없습니다. 2D 중계로 지휘하세요.'
                          : undefined
                      }
                      className="btn-ghost whitespace-nowrap sm:col-span-4 w-full border-emerald-500/45 px-3 py-2.5 sm:py-3 text-xs sm:text-sm text-emerald-200 hover:bg-emerald-500/10"
                    >
                      {isNextMatchMandatoryLive2D ? (
                        <Lock className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <FastForward className="w-4 h-4" />
                      )}
                      {isNextMatchMandatoryLive2D ? '스킵 잠금' : '1경기 스킵'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      id="solo-live-auto-btn"
                      type="button"
                      onClick={liveAutoActive ? stopLiveAuto : handleStartLiveAuto}
                      disabled={
                        !liveAutoActive &&
                        (controlsBlocked || isNextMatchMandatoryLive2D)
                      }
                      title={
                        !liveAutoActive && isNextMatchMandatoryLive2D
                          ? '빅매치는 건너뛸 수 없습니다. 2D 중계로 지휘하세요.'
                          : undefined
                      }
                      className={`btn-ghost whitespace-nowrap min-h-9 px-2 sm:px-3 py-2 text-xs ${
                        liveAutoActive
                          ? 'border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/10'
                          : 'border-sky-500/40 text-sky-200 hover:bg-sky-500/10'
                      }`}
                    >
                      {!liveAutoActive && isNextMatchMandatoryLive2D ? (
                        <Lock className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <Radio className={`w-3.5 h-3.5 ${liveAutoActive ? 'animate-pulse' : ''}`} />
                      )}
                      {liveAutoActive
                        ? '자동진행 중단'
                        : isNextMatchMandatoryLive2D
                          ? '자동진행 잠금'
                          : '라이브 자동진행'}
                    </button>

                    <button
                      id="unified-skip-btn"
                      type="button"
                      onClick={handleStartUnifiedSkip}
                      disabled={controlsBlocked || isNextMatchMandatoryLive2D}
                      title={
                        isNextMatchMandatoryLive2D
                          ? '빅매치는 건너뛸 수 없습니다. 2D 중계로 지휘하세요.'
                          : undefined
                      }
                      className="btn-ghost whitespace-nowrap min-h-9 border-amber-400/35 px-2 sm:px-3 py-2 text-xs text-amber-200 hover:bg-amber-500/10"
                    >
                      {isNextMatchMandatoryLive2D ? (
                        <Lock className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <SkipForward className="w-3.5 h-3.5" />
                      )}
                      {isNextMatchMandatoryLive2D ? '연속 스킵 잠금' : '연속 스킵'}
                    </button>
                  </div>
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
                </div>
              </MatchDayTacticsRoom>
            )}

            {/* Recent Match History Strip */}
            {season.userMatchHistory.length > 0 && (
              <div className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="hud-title hud-title--mono">최근 경기 결과</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {[...season.userMatchHistory]
                    .reverse()
                    .slice(0, 6)
                    .map((m) => {
                      const isHome = m.homeTeamId === USER_CLUB_ID;
                      const opp = clubsById[isHome ? m.awayTeamId : m.homeTeamId];
                      const ug = isHome ? m.homeGoals : m.awayGoals;
                      const og = isHome ? m.awayGoals : m.homeGoals;
                      const badge =
                        ug > og
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : ug < og
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-slate-400/10 text-slate-300';
                      return (
                        <button
                          key={m.fixtureId}
                          type="button"
                          onClick={() => setInspectedMatch(m)}
                          className="flex min-h-9 items-center justify-between gap-2 rounded-md border border-transparent bg-canvas px-3 py-2 text-left text-xs tabular-nums transition-colors duration-150 hover:border-emerald-500/40 cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="shrink-0 text-[11px] text-slate-500">
                              {m.round}R
                            </span>
                            {/* home side first, the same order as the result card beside it */}
                            <span className="min-w-0 break-keep font-semibold text-slate-200">
                              {isHome ? '내 팀' : (opp?.name ?? '상대')}{' '}
                              <span className="font-normal text-slate-500">vs</span>{' '}
                              {isHome ? (opp?.name ?? '상대') : '내 팀'}
                            </span>
                          </div>
                          <span className="flex shrink-0 items-center gap-1">
                            <span className={`whitespace-nowrap rounded px-2 py-0.5 font-display font-bold ${badge}`}>
                              {m.homeGoals} : {m.awayGoals}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Latest Match Report + League Top Scorers & Assisters Side Card (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            {displayLastMatch ? (
              <MatchReportPanel
                match={displayLastMatch}
                clubsById={clubsById}
                youthGrowthEvents={season.youthMatchGrowthEvents}
                onSelectPlayer={(playerId) => setInspectedPlayer({ playerId })}
                onOpenDetail={(m) => setInspectedMatch(m)}
              />
            ) : (
              <div className="empty-state">
                <strong className="block text-sm text-white">
                  {league.koreanName}{' '}
                  {state.storyMode
                    ? state.storyMode.seasonLabel
                    : `시즌 ${season.seasonNumber ?? 1}`}{' '}
                  개막 전
                </strong>
                <span>
                  {!state.storyMode && (season.seasonNumber ?? 1) === 1
                    ? `${josa(season.replacedClubName, '을/를')} 대신해 이 리그에 들어왔습니다. 첫 상대의 전술부터 살피세요.`
                    : `${state.userClub.name}의 시즌 첫 경기입니다. 상대 전술부터 살피세요.`}
                </span>
              </div>
            )}

            {!liveAutoActive && (
              <CompactLiveStandings
                title={`${league.koreanName} 순위`}
                standings={displayStandings}
                myClubId={USER_CLUB_ID}
                variant="league"
                uclSpots={league.uclSpots}
                relegationSpots={league.relegationSpots}
                roundLabel={`${displayRound}/${season.totalRounds}R`}
                onSelectClub={(teamId) => {
                  const c = clubsById[teamId];
                  if (c) setInspectedClub({ club: c, leagueId: season.leagueId });
                }}
              />
            )}

            {season.currentRound > 0 && (() => {
              const leagueList = Object.values(season.allPlayerStats).filter(
                (s) => s.appearances > 0,
              );
              const sideScorers = [...leagueList]
                .filter((s) => s.goals > 0)
                .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
                .slice(0, 5);
              const sideAssisters = [...leagueList]
                .filter((s) => s.assists > 0)
                .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
                .slice(0, 5);
              return (
                <LeagueLeadersSideCard
                  scorers={sideScorers}
                  assisters={sideAssisters}
                  myClubId={USER_CLUB_ID}
                  maxRows={5}
                  desktopLayout="stack"
                  onSelectPlayer={(entry) =>
                    setInspectedPlayer({
                      playerId: entry.playerId,
                      fallbackStats: entry,
                    })
                  }
                />
              );
            })()}
          </div>
          </div>
        </div>
      )}

      {/* TAB 2: 스쿼드/전술 (좌측 포메이션 · 우측 선수 전술/훈련장/아카데미/기록 전환) */}
      {activeTab === 'squad' && (
        <div className={tabPanelClass}>
        <SquadManagerModal
          key={`squad-${squadInitialTab}-${squadOpenSeq}`}
          embedded
          initialRightTab={squadInitialTab}
          nextOpponent={
            nextOpponent
              ? {
                  opponent: nextOpponent,
                  opponentRoster: nextOpponentRoster,
                  isHome: isNextHome,
                }
              : null
          }
          liveAutoEdit={
            liveAutoActive
              ? {
                  editing: tacticEditMode,
                  onStartEdit: startTacticEdit,
                  onConfirmEdit: handleConfirmLiveTacticEdit,
                }
              : undefined
          }
        />
        </div>
      )}

      {/* TAB 2.5: 클럽하우스 & 훈련장 캠퍼스 RPG (솔로 커리어/왕조 전용) */}
      {activeTab === 'clubhouse' && showClubhouseTab && (
        <div className={tabPanelClass}>
        <ClubhouseCampusView
          paused={
            newsModalOpen ||
            trophyCabinetOpen ||
            alwaysFaOpen ||
            phoneTarget !== null ||
            liveOddsOpen ||
            Boolean(inspectedPlayer) ||
            Boolean(inspectedMatch) ||
            Boolean(inspectedClub) ||
            activeBlockingModal !== null
          }
          nextMatchSummary={
            nextOpponent
              ? {
                  opponentName: nextOpponent.name,
                  isHome: isNextHome,
                  isNeutral: isNextCupFinal,
                  competitionLabel: isNextCupMatch
                    ? (season.cup?.meta.koreanName ?? '자국 컵')
                    : league.koreanName,
                  roundLabel: isNextCupMatch
                    ? (pendingCupStage ? CUP_STAGE_LABELS[pendingCupStage] : '컵')
                    : `${season.currentRound + 1}R`,
                }
              : null
          }
          onOpenTacticsTab={() => openSquadAtRightTab('tactics')}
          onOpenTrainingTab={() => openSquadAtRightTab('training')}
          onOpenAcademyTab={() => openSquadAtRightTab('academy')}
          onOpenMatchTab={() => setActiveTab('match')}
          onOpenTrophyCabinet={handleOpenTrophyCabinet}
          onOpenPhone={!controlsBlocked ? setPhoneTarget : undefined}
          onInspectPlayer={(playerId) => setInspectedPlayer({ playerId })}
        />
        </div>
      )}

      {/* TAB 3: 순위/기록 (5대 리그 전환 지원) */}
      {activeTab === 'standings' && (
        <div className={`space-y-4 ${tabPanelClass}`}>
          {/* 5대 리그 전환 탭 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="hud-title text-sm">
              유럽 5대 리그 순위
            </div>
            <div
              data-no-swipe="true"
              className="flex items-center gap-0.5 rounded-md border border-line bg-canvas p-0.5 sm:flex-wrap max-sm:w-full max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[mask-image:linear-gradient(to_right,#000_88%,transparent)]"
            >
              {LEAGUES.map((lg) => {
                const active = viewedLeagueId === lg.id;
                const isMine = lg.id === season.leagueId;
                return (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => setStandingsLeagueId(lg.id)}
                    aria-pressed={active}
                    className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'bg-hover text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>{lg.koreanName}</span>
                    {isMine && (
                      <span
                        className={`rounded border px-1 text-[11px] font-black whitespace-nowrap ${
                          active
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-line text-emerald-300/80'
                        }`}
                      >
                        내 팀
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4">
              <StandingsTable
                standings={viewedStandings}
                clubsById={viewedClubsById}
                uclSpots={viewedLeagueMeta.uclSpots}
                relegationSpots={viewedLeagueMeta.relegationSpots}
                onSelectClub={(clubId) => {
                  const club = viewedClubsById[clubId];
                  if (club) {
                    setInspectedClub({ club, leagueId: viewedLeagueId });
                  }
                }}
              />
              {isViewingUserLeague &&
                (season.monthlyAwards?.history?.length ?? 0) > 0 && (
                  <MonthlyAwardsHistoryCard
                    history={season.monthlyAwards!.history}
                    activeHotStreaks={season.monthlyAwards!.activeHotStreaks}
                    onSelectPlayer={(pid) => setInspectedPlayer({ playerId: pid })}
                  />
                )}
            </div>

            <div className="lg:col-span-5 space-y-4">
              {!isViewingUserLeague && (
                <div className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white whitespace-nowrap">
                        <span
                          className="h-3.5 w-[3px] shrink-0 rounded-sm"
                          style={{ backgroundColor: viewedLeagueMeta.accentColor }}
                        />
                        {viewedLeagueMeta.koreanName}
                      </span>
                      <span className="text-xs font-bold text-slate-400 tabular-nums whitespace-nowrap">
                        {viewedBgLeague?.currentRound ?? 0} /{' '}
                        {viewedLeagueMeta.totalRounds}R{' '}
                        {(viewedBgLeague?.currentRound ?? 0) >= viewedLeagueMeta.totalRounds
                          ? '종료'
                          : (viewedBgLeague?.currentRound ?? 0) === 0
                            ? '개막 전'
                            : '진행 중'}
                      </span>
                    </div>
                    {viewedBgLeague?.cup && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-300">
                        <Trophy className="w-3 h-3" />
                        {viewedBgLeague.cup.completed && viewedBgLeague.cup.championTeamId
                          ? `${viewedBgLeague.cup.meta.koreanName} 우승: ${
                              viewedClubsById[viewedBgLeague.cup.championTeamId]?.name ??
                              viewedBgLeague.cup.championTeamId
                            }`
                          : `${viewedBgLeague.cup.meta.koreanName} 진행 중`}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400 break-keep">
                    내 리그와 함께 라운드가 넘어갑니다. 여기 기록도 발롱도르와 월드 베스트 11 후보에 들어갑니다.
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <div className="hud-title hud-title--gold text-xs tabular-nums">
                    {viewedLeagueMeta.koreanName} 개인 기록 TOP 10
                  </div>
                  <span className="text-[11px] text-slate-500 whitespace-nowrap">
                    이름을 누르면 상세 기록
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-0.5 rounded-md border border-line bg-canvas p-0.5 text-[11px]">
                  {(
                    [
                      ['goals', '득점'],
                      ['assists', '도움'],
                      ['cleanSheets', '클린시트'],
                      ['rating', '평점'],
                    ] as [RecordSubTab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRecordTab(id)}
                      className={`min-h-9 rounded py-1.5 font-bold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                        recordTab === id
                          ? 'bg-hover text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {activeLeaderboard.length === 0 ? (
                  <p className="empty-state">
                    아직 기록 없음
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {activeLeaderboard.map((entry, idx) => (
                      <div
                        key={`${entry.teamId}-${entry.playerId}`}
                        className={`flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs tabular-nums ${
                          entry.isUserTeam ? 'bg-emerald-500/12' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-display w-4 shrink-0 text-slate-500 font-bold text-center">
                            {idx + 1}
                          </span>
                          {(() => {
                            const nat = getPlayerNationalityMeta(entry.playerId);
                            return nat ? (
                              <CountryFlagSvg
                                code={nat.nationalityCode}
                                nationality={nat.nationality}
                                size="xs"
                              />
                            ) : null;
                          })()}
                          <PlayerNameButton
                            onClick={() =>
                              setInspectedPlayer({
                                playerId: entry.playerId,
                                fallbackStats: entry,
                              })
                            }
                            className="font-bold text-slate-100"
                          >
                            {entry.playerName}
                          </PlayerNameButton>
                          <ClubTag
                            shortName={entry.teamShortName}
                            primaryColor={entry.teamPrimaryColor}
                            isUserTeam={entry.isUserTeam}
                          />
                        </div>
                        <span className="font-display text-sm font-bold text-emerald-300 shrink-0 whitespace-nowrap">
                          {recordTab === 'goals' && `${entry.goals}골`}
                          {recordTab === 'assists' && `${entry.assists}도움`}
                          {recordTab === 'cleanSheets' && `${entry.cleanSheets}회`}
                          {recordTab === 'rating' && entry.avgRating.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: 자국 컵 토너먼트 */}
      {activeTab === 'cup' && season.cup && (
        <div className={`space-y-4 ${tabPanelClass}`}>
          {isNextCupMatch && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/50 bg-amber-950/20 p-3 sm:p-4">
              <div className="min-w-0">
                <div className="text-xs font-black text-amber-300 break-keep">
                  다음 경기 · {season.cup.meta.koreanName}{' '}
                  {pendingCupStage ? CUP_STAGE_LABELS[pendingCupStage] : ''}
                </div>
                <p className="mt-0.5 text-xs text-slate-400 break-keep">
                  상대: <strong className="text-white">{nextOpponent?.name}</strong> · 단판. 비기면 연장전과 승부차기
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('match')}
                  disabled={controlsBlocked}
                  className="btn-primary whitespace-nowrap min-h-9 px-4 py-2 text-xs"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  경기 화면으로
                </button>
                <button
                  type="button"
                  onClick={handleSingleMatchSkip}
                  disabled={controlsBlocked}
                  className="btn-ghost whitespace-nowrap min-h-9 border-amber-400/40 px-3 py-2 text-xs text-amber-200 hover:bg-amber-500/10"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  1경기 스킵
                </button>
              </div>
            </div>
          )}
          <CupBracketView
            cup={season.cup}
            clubs={season.clubs}
            leagueId={season.leagueId}
            onSelectMatch={(m) => setInspectedMatch(m)}
          />
        </div>
      )}

      {/* TAB 4: 이적시장 */}
      {activeTab === 'transfer' && (
        <div className={`space-y-5 ${tabPanelClass}`}>
          {season.transferMarket.isOpen ? (
            <TransferMarketModal embedded />
          ) : (
            <div className="rounded-lg border border-line bg-panel px-4 py-5 text-center space-y-3">
              <h3 className="text-sm sm:text-base font-bold text-white break-keep">
                {nextTransferRound !== null
                  ? `다음 이적시장은 ${nextTransferRound}라운드가 끝나면 열립니다`
                  : '이번 시즌 이적시장은 모두 끝났습니다'}
              </h3>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {nextTransferRound === null &&
                  !state.storyMode &&
                  (season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1) < 3 && (
                    <span className="inline-flex min-h-7 items-center rounded-md bg-canvas px-2.5 text-[11px] font-bold text-slate-300 whitespace-nowrap">
                      다음 이적시장 · 시즌이 끝난 뒤
                    </span>
                  )}
                <button
                  type="button"
                  disabled={controlsBlocked}
                  onClick={() => setAlwaysFaOpen(true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/[0.08] px-3 text-xs font-bold text-emerald-200 transition-colors duration-150 hover:bg-emerald-500/18 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  FA 시장 열기
                </button>
              </div>
            </div>
          )}

          {/* Transfer History */}
          <SeasonTransferHistoryCard
            season={season}
            starters={state.starters}
            bench={state.bench}
            userClubName={state.userClub.name}
          />
        </div>
      )}

      {/* Real-Time Match Broadcast Modal (0' -> 45' HT -> 90' FT -> ET/PK) */}
      {shouldRenderLiveMatchBroadcast(season.liveHalftime) && (
        <LiveMatchBroadcast clubsById={clubsById} />
      )}

      {/* v12.88 phone: floating kickoff bar while the real buttons are still below the fold */}
      {activeTab === 'match' &&
        nextOpponent &&
        primaryCtaEl &&
        primaryCtaBelowView &&
        skipFlowState === 'idle' &&
        !liveAutoActive &&
        !skipConfirmOpen &&
        activeBlockingModal === null &&
        !shouldRenderLiveMatchBroadcast(season.liveHalftime) && (
          <div className="sm:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <div className="grid grid-cols-12 gap-2">
              <button
                type="button"
                onClick={handlePlayNextRound}
                disabled={controlsBlocked && !isLiveAutoIntermission}
                className="btn-primary col-span-8 min-h-11 gap-1.5 px-3 text-sm whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                {isNextMatchMandatoryLive2D ? '2D 직접 지휘' : '경기 진행'}
              </button>
              <button
                type="button"
                onClick={handleSingleMatchSkip}
                disabled={controlsBlocked || isNextMatchMandatoryLive2D}
                className="btn-ghost col-span-4 min-h-11 border-emerald-500/45 px-2 text-xs text-emerald-200 whitespace-nowrap"
              >
                {isNextMatchMandatoryLive2D ? (
                  <Lock className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <FastForward className="w-4 h-4" />
                )}
                {isNextMatchMandatoryLive2D ? '잠금' : '1경기 스킵'}
              </button>
            </div>
          </div>
        )}

      {/* Fast-Forward Unified Simulation Modal */}
      <FastSimModal
        mode={skipFlowState === 'running' ? 'unified' : null}
        clubsById={clubsById}
        onPausedForTransfer={() => setSkipFlowState('paused_for_transfer')}
        onOpenCupPreview={() => {
          setSkipFlowState('idle');
          setActiveTab('match');
        }}
        onStoppedForSpotlight={(sp) => {
          setSkipFlowState('idle');
          setActiveTab('match');
          setSpotlightStopNotice({
            message: formatSpotlightSkipStopMessage(sp),
            matchKey: currentMatchKey,
          });
        }}
        onStoppedForStoryBigMatch={(name) => {
          setSkipFlowState('idle');
          setActiveTab('match');
          setSpotlightStopNotice({
            message: `빅매치 ${name}전 앞에서 스킵을 멈췄습니다`,
            matchKey: currentMatchKey,
          });
        }}
        onClose={() => setSkipFlowState('idle')}
      />

      {skipConfirmOpen && (() => {
        // same target as FastSimModal (stops when the next transfer window opens)
        const stopRound = nextTransferRound !== null ? nextTransferRound : season.totalRounds;
        const matchCount = Math.max(0, stopRound - season.currentRound);
        return (
          <div
            className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3"
            onClick={() => setSkipConfirmOpen(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSkipConfirmOpen(false);
            }}
          >
            <ModalBodyLock />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="연속 스킵 확인"
              className="modal-panel w-full max-w-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h2 className="modal-title">연속 스킵</h2>
                <button
                  type="button"
                  aria-label="닫기"
                  onClick={() => setSkipConfirmOpen(false)}
                  className="btn-ghost min-h-8 min-w-8 px-2"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3 p-4">
                <div className="flex items-baseline justify-between gap-3 rounded-lg border border-line bg-canvas px-3 py-2.5">
                  <span className="text-xs text-slate-400 tabular-nums">
                    {season.currentRound + 1}R → {stopRound}R
                  </span>
                  <span className="text-sm font-black text-white tabular-nums">{matchCount}경기</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300 break-keep">
                  이적시장, 컵 경기, 빅매치 앞에서는 멈춥니다. 도중에 직접 멈춰도 됩니다.
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => setSkipConfirmOpen(false)}
                    className="btn-ghost min-h-10 px-4 text-sm"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    onClick={confirmUnifiedSkip}
                    className="btn-primary min-h-10 px-4 text-sm"
                  >
                    <SkipForward className="w-4 h-4" />
                    시작
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 1-Match Instant Skip Summary Modal */}
      {activeBlockingModal === 'quick_skip_result' && season.lastUserMatch && (() => {
        const m = season.lastUserMatch;
        const lastReport = season.lastPostMatchTacticsReport ?? null;
        const mReport =
          m.tacticsGrowthReport ??
          (lastReport && isReportForMatch(lastReport, m) ? lastReport : null);
        const home = clubsById[m.homeTeamId];
        const away = clubsById[m.awayTeamId];
        if (!home || !away) return null;
        const isHome = m.homeTeamId === USER_CLUB_ID;
        const ug = isHome ? m.homeGoals : m.awayGoals;
        const og = isHome ? m.awayGoals : m.homeGoals;
        const userWonPk =
          m.extraTime?.penalties &&
          m.extraTime.penalties.winnerTeamId === USER_CLUB_ID;
        const userLostPk =
          m.extraTime?.penalties &&
          m.extraTime.penalties.winnerTeamId !== USER_CLUB_ID;
        const outcome = userWonPk
          ? '승부차기 승'
          : userLostPk
            ? '승부차기 패'
            : ug > og
              ? '승리'
              : ug < og
                ? '패배'
                : '무승부';
        const outcomeCls =
          userWonPk || ug > og
            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
            : userLostPk || ug < og
              ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
              : 'border-line-strong text-slate-200';
        const goalEvents = m.events.filter((e) => e.type === 'goal');
        const momTeamId = m.playerRatings.find((r) => r.playerId === m.momPlayerId)?.teamId;
        const momClub = momTeamId ? clubsById[momTeamId] : undefined;

        return (
          <div
            key={`quick-skip-${m.fixtureId}`}
            className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <ModalBodyLock />
            <div className="modal-panel flex w-full max-w-lg max-h-[90dvh] flex-col overflow-hidden">
              <div className="modal-header shrink-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h3 className="modal-title">
                    {matchStageTitle(m)} 경기 결과
                  </h3>
                  <span className={`rounded border px-1.5 py-px text-[11px] font-black whitespace-nowrap ${outcomeCls}`}>
                    {outcome}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickSkipModalOpen(false)}
                  className="modal-close"
                  aria-label="닫기"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3">
                {/* Scoreboard */}
                <div className="grid grid-cols-3 items-center text-center gap-2 rounded-lg bg-canvas px-2 py-4">
                  <div className="flex flex-col items-center">
                    <JerseySvg
                      primaryColor={home.primaryColor}
                      secondaryColor={home.secondaryColor}
                      pattern={home.pattern}
                      label={home.shortName}
                      size={42}
                    />
                    <span
                      className={`mt-1.5 text-xs break-keep ${
                        home.isUser ? 'font-extrabold text-emerald-300' : 'font-semibold text-slate-300'
                      }`}
                    >
                      {home.name}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatFormationShort(m.homeFormation)} · {TACTICS[m.homeTactic].shortName}
                    </span>
                  </div>

                  <div className="font-display text-3xl sm:text-4xl font-bold text-white tabular-nums whitespace-nowrap">
                    {m.homeGoals} <span className="text-slate-600">:</span>{' '}
                    {m.awayGoals}
                  </div>

                  <div className="flex flex-col items-center">
                    <JerseySvg
                      primaryColor={away.primaryColor}
                      secondaryColor={away.secondaryColor}
                      pattern={away.pattern}
                      label={away.shortName}
                      size={42}
                    />
                    <span
                      className={`mt-1.5 text-xs break-keep ${
                        away.isUser ? 'font-extrabold text-emerald-300' : 'font-semibold text-slate-300'
                      }`}
                    >
                      {away.name}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatFormationShort(m.awayFormation)} · {TACTICS[m.awayTactic].shortName}
                    </span>
                  </div>

                  <div className="col-span-3 mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold text-amber-200 tabular-nums">
                    <Star className="w-3.5 h-3.5 shrink-0 text-amber-300 fill-current" />
                    {momClub && (
                      <ClubTag
                        shortName={momClub.shortName}
                        primaryColor={momClub.primaryColor}
                        isUserTeam={momClub.id === USER_CLUB_ID}
                      />
                    )}
                    <span className="break-keep">
                      MOM <MomNameRating name={m.momPlayerName} rating={m.momRating} />
                    </span>
                  </div>
                </div>

                {blockingModalFlags.resultInterrupted && (
                  <p className="text-center text-[11px] text-slate-400 break-keep">{CUT_OFF_MATCH_NOTE}</p>
                )}

                {leagueRankMove && isLeagueMatch(m) && (
                  <p id="result-league-rank" className="text-center text-xs text-slate-300 tabular-nums break-keep">
                    <strong
                      className={`font-bold ${
                        leagueRankMove.climbed > 0
                          ? 'text-emerald-300'
                          : leagueRankMove.climbed < 0
                            ? 'text-rose-300'
                            : 'text-white'
                      }`}
                    >
                      {leagueRankMove.place}
                    </strong>
                    {leagueRankMove.gap && ` · ${leagueRankMove.gap}`}
                  </p>
                )}

                {/* v12.91 the assistant played this one with another tactic: say so where the tactic is read */}
                {m.coachVariedFrom && (
                  <div className="rounded-md border border-sky-400/35 bg-sky-500/[0.08] px-2.5 py-1.5 text-[11px] font-bold text-sky-200 break-keep">
                    {coachVariationLine(m.coachVariedFrom, isHome ? m.homeTactic : m.awayTactic)}
                  </div>
                )}

                {/* Goal & Assist List */}
                <div className="rounded-lg bg-canvas p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-400">
                    득점 · 도움
                  </div>
                  {goalEvents.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      골 없이 끝났습니다.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {goalEvents.map((ev, idx) => {
                        const evClub = clubsById[ev.teamId];
                        return (
                          <div
                            key={`${ev.minute}-${idx}`}
                            className="flex items-baseline gap-x-2 text-xs"
                          >
                            <span className="min-w-7 shrink-0 font-display font-bold text-slate-500 tabular-nums">
                              {formatMatchEventMinute(ev)}
                            </span>
                            {evClub && (
                              <ClubTag
                                shortName={evClub.shortName}
                                primaryColor={evClub.primaryColor}
                                isUserTeam={evClub.id === USER_CLUB_ID}
                              />
                            )}
                            {/* the assist wraps under the scorer, not under the minute */}
                            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 break-keep">
                              <span className="font-bold text-white">{ev.scorerName}</span>
                              {ev.assistName && (
                                <span className="text-[11px] text-slate-400">도움 {ev.assistName}</span>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Stats Strip */}
                <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
                  <div className="rounded-md bg-canvas px-1 py-2">
                    <div className="text-[11px] text-slate-500">점유율</div>
                    <div className="font-display text-sm font-bold text-white">
                      {m.homePossession}:{100 - m.homePossession}
                    </div>
                  </div>
                  <div className="rounded-md bg-canvas px-1 py-2">
                    <div className="text-[11px] text-slate-500">xG</div>
                    <div className="font-display text-sm font-bold text-emerald-300">
                      {m.homeXg.toFixed(1)}:{m.awayXg.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-md bg-canvas px-1 py-2">
                    <div className="text-[11px] text-slate-500">슈팅</div>
                    <div className="font-display text-sm font-bold text-white">
                      {m.homeShots}:{m.awayShots}
                    </div>
                  </div>
                  <div className="rounded-md bg-canvas px-1 py-2">
                    <div className="text-[11px] text-slate-500">유효슈팅</div>
                    <div className="font-display text-sm font-bold text-sky-300">
                      {m.homeShotsOnTarget}:{m.awayShotsOnTarget}
                    </div>
                  </div>
                </div>

                {m.spotlightOutcomeNote && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/[0.08] px-2.5 py-1.5 text-[11px] font-bold text-amber-100 break-keep">
                    {m.spotlightBadge && (
                      <span className="rounded border border-amber-400/45 bg-amber-500/20 px-1.5 py-px text-[11px] font-black text-amber-200 whitespace-nowrap shrink-0">
                        {m.spotlightBadge}
                      </span>
                    )}
                    <span>{m.spotlightOutcomeNote}</span>
                  </div>
                )}

                {mReport && <PostMatchTacticsReportCard report={mReport} compact />}
              </div>

              {/* pressed after every match: the button never shares its row with text of changing length */}
              <div className="modal-footer shrink-0">
                <button
                  type="button"
                  onClick={() => setQuickSkipModalOpen(false)}
                  className="btn-primary w-full whitespace-nowrap min-h-9 px-4 py-2 text-xs sm:w-auto"
                >
                  {season.transferMarket.isOpen
                    ? '이적시장 입장 →'
                    : '확인'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Domestic Cup Victory Pixel Trophy Celebration Modal (live match, 1-match skip, or fast-sim) */}
      {activeBlockingModal === 'cup_champion' && season.cup && (
        <CupChampionModal
          key={`season-cup-champion-${season.seasonNumber ?? 1}-${season.leagueId}`}
          cup={season.cup}
          leagueId={season.leagueId}
          userClub={state.userClub}
          managerName={state.manager.name}
          managerAvatar={state.manager.avatar}
          clubsById={clubsById}
          onClose={markCupCelebrated}
        />
      )}

      {/* Mid-Season Transfer Market Modal (gated by single active blocking modal queue) */}
      {activeBlockingModal === 'transfer_market' && (
        <TransferMarketModal
          key={`season-transfer-${season.currentRound}-${season.transferMarket.completedWindows.length}`}
          onMinimize={() => setActiveTab('transfer')}
        />
      )}

      {/* Post-Transfer Skip Resume Prompt ([계속 스킵] vs [일시정지]) */}
      {activeBlockingModal === 'skip_resume_prompt' &&
        state.phase === 'season' &&
        (season.currentRound < season.totalRounds || Boolean(pendingCupNode)) && (
          <div
            key={`skip-resume-prompt-${season.currentRound}`}
            className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <ModalBodyLock />
            <div className="modal-panel modal-scroll w-full max-w-sm p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0">
                  <h3 className="hud-title hud-title--gold text-sm sm:text-base">
                    이적시장 종료
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400 break-keep tabular-nums">
                    {nextTransferRound !== null
                      ? `다음 이적시장(${nextTransferRound}R)까지 계속 스킵할까요?`
                      : `시즌 종료(${season.totalRounds}R)까지 계속 스킵할까요?`}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  id="skip-transfer-pause-btn"
                  type="button"
                  onClick={() => setSkipFlowState('idle')}
                  className="btn-ghost whitespace-nowrap min-h-9 px-4 py-2 text-xs"
                >
                  일시정지
                </button>
                <button
                  id="skip-transfer-resume-btn"
                  type="button"
                  onClick={() => setSkipFlowState('running')}
                  className="btn-primary whitespace-nowrap min-h-9 px-4 py-2 text-xs"
                >
                  계속 스킵
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Live Auto-Advance Domestic Cup Alert Popup */}
      {activeBlockingModal === 'live_auto_cup_prompt' &&
        pendingCupNode &&
        pendingCupStage &&
        season.cup && (() => {
        const cupOpp =
          clubsById[
            pendingCupNode.homeTeamId === USER_CLUB_ID
              ? pendingCupNode.awayTeamId
              : pendingCupNode.homeTeamId
          ];
        return (
          <div
            key={`live-auto-cup-${pendingCupStage}`}
            className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <ModalBodyLock />
            <div className="modal-panel modal-panel--gold modal-scroll w-full max-w-md p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center">
                  <PixelTrophySvg
                    variant={getDomesticCupTrophyVariant(season.leagueId)}
                    size={34}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-amber-300 break-keep">
                    컵 경기 차례 · 자동진행 멈춤
                  </div>
                  <h3 className="mt-0.5 text-sm sm:text-base font-extrabold text-white break-keep">
                    {season.cup.meta.koreanName} {CUP_STAGE_LABELS[pendingCupStage]} vs{' '}
                    <span className="text-emerald-300">{cupOpp?.name ?? '상대팀'}</span>
                  </h3>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={stopLiveAuto}
                  className="btn-ghost whitespace-nowrap min-h-9 px-3 py-2 text-xs"
                >
                  자동진행 중단
                </button>
                <button
                  type="button"
                  disabled={isNextMatchMandatoryLive2D}
                  onClick={() => {
                    if (isNextMatchMandatoryLive2D) return;
                    setLiveAutoCupPromptOpen(false);
                    launchNextLiveAutoMatch(true);
                  }}
                  className="btn-ghost whitespace-nowrap min-h-9 border-sky-500/45 px-3 py-2 text-xs text-sky-200 hover:bg-sky-500/10"
                >
                  {isNextMatchMandatoryLive2D ? (
                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                  ) : (
                    <Radio className="w-3.5 h-3.5" />
                  )}
                  {isNextMatchMandatoryLive2D ? '2D 직접 지휘 필수' : '스코어보드로 보기'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiveAutoCupPromptOpen(false);
                    setLiveAutoUserPaused(true);
                    setActiveTab('match');
                  }}
                  className="btn-primary whitespace-nowrap min-h-9 px-4 py-2 text-xs"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  전술 보고 2D 지휘
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Live Auto-Advance Resume Confirmation Modal (after Cup/2D play, Transfer Market, or Injury) */}
      {activeBlockingModal === 'live_auto_resume_prompt' &&
        liveAutoActive &&
        liveAutoResumePrompt !== null && (
          <div
            key={`live-auto-resume-${liveAutoResumePrompt}`}
            className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <ModalBodyLock />
            <div className="modal-panel modal-scroll w-full max-w-sm p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0">
                  <h3 className="hud-title text-sm sm:text-base">
                    {LIVE_AUTO_RESUME_COPY[liveAutoResumePrompt].title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400 break-keep">
                    {LIVE_AUTO_RESUME_COPY[liveAutoResumePrompt].subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  id="live-auto-resume-pause-btn"
                  type="button"
                  onClick={() => {
                    setLiveAutoResumePrompt(null);
                    setLiveAutoUserPaused(true);
                  }}
                  className="btn-ghost whitespace-nowrap min-h-9 px-4 py-2 text-xs"
                >
                  일시정지
                </button>
                <button
                  id="live-auto-resume-continue-btn"
                  type="button"
                  onClick={() => {
                    setLiveAutoResumePrompt(null);
                    setLiveAutoUserPaused(false);
                  }}
                  className="btn-primary whitespace-nowrap min-h-9 px-4 py-2 text-xs"
                >
                  이어서 자동진행
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Club Squad Modal */}
      <ClubSquadModal
        club={inspectedClub?.club ?? null}
        roster={
          inspectedClub
            ? resolveClubRoster({
                clubId: inspectedClub.club.id,
                club: inspectedClub.club,
                leagueId: inspectedClub.leagueId,
                season,
                userStarters: state.starters,
                userBench: state.bench,
              })
            : []
        }
        statsMap={
          inspectedClub?.leagueId && inspectedClub.leagueId !== season.leagueId
            ? (season.otherLeagues?.[inspectedClub.leagueId]?.playerStats ??
              season.allPlayerStats)
            : season.allPlayerStats
        }
        staffCoachId={
          inspectedClub?.club.id === USER_CLUB_ID
            ? (season.staffCoach?.hiredCoachId ?? null)
            : null
        }
        conditionMap={season.playerConditions}
        onSelectPlayer={(player) => {
          setInspectedClub(null);
          setInspectedPlayer({ playerId: player.id });
        }}
        onClose={() => setInspectedClub(null)}
      />

      {/* Match Detail Modal */}
      <MatchDetailModal
        key={inspectedMatch?.fixtureId ?? 'season-match-detail'}
        match={inspectedMatch}
        clubsById={clubsById}
        onSelectPlayer={(playerId) => setInspectedPlayer({ playerId })}
        findReport={(m) => findStoredMatchReport(m, season)}
        onClose={() => setInspectedMatch(null)}
      />

      {/* Player Detail Modal with Competition Breakdown */}
      {inspectedPlayer && (() => {
        const oppCtx = inspectedPlayer.overrideContext ?? null;
        const resolved =
          oppCtx?.player ??
          resolvePlayerById({
            playerId: inspectedPlayer.playerId,
            starters: state.starters,
            bench: state.bench,
            season,
            fallbackStats: inspectedPlayer.fallbackStats,
          });
        const breakdown = buildPlayerCompetitionBreakdown(
          inspectedPlayer.playerId,
          season,
          inspectedPlayer.fallbackStats,
        );
        const starterIdx = resolved
          ? state.starters.findIndex((p) => p?.id === resolved.id)
          : -1;
        const isUserPlayer =
          starterIdx >= 0 ||
          Boolean(resolved && state.bench.some((p) => p?.id === resolved.id));
        const matchedSlotSynergy = isUserPlayer
          ? starterIdx >= 0
            ? (chemistry.slotSynergies?.[starterIdx] ?? null)
            : null
          : (oppCtx?.slotSynergy ?? null);
        const matchedSlotSubPos = isUserPlayer
          ? starterIdx >= 0
            ? FORMATIONS[state.formation]?.slots[starterIdx]?.subPosition
            : undefined
          : oppCtx?.slotSubPosition;
        const matchedMgrTrait = isUserPlayer
          ? state.manager.traitId
          : (oppCtx?.managerTraitId ?? null);
        return (
          <PlayerDetailModal
            player={resolved}
            slotSubPosition={matchedSlotSubPos}
            managerTraitId={matchedMgrTrait}
            managerRating={isUserPlayer ? undefined : oppCtx?.managerRating}
            slotSynergy={matchedSlotSynergy}
            seasonStats={breakdown.total}
            competitionStats={breakdown}
            condition={
              resolved ? (season.playerConditions?.[resolved.id] ?? null) : null
            }
            comparePool={
              isUserPlayer
                ? [...state.starters, ...state.bench].filter((p): p is NonNullable<typeof p> => p !== null)
                : undefined
            }
            onClose={() => setInspectedPlayer(null)}
          />
        );
      })()}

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
          editLocked={controlsBlocked}
        />
      )}

      {phoneTarget && <ManagerPhoneSheet target={phoneTarget} onClose={() => setPhoneTarget(null)} />}

      {liveOddsOpen && (() => {
        const oddsData = ensureSeasonOddsHistories({
          season,
          userStarters: state.starters,
          userBench: state.bench,
        });
        return (
          <LiveOddsModal
            titleHistory={oddsData.titleOddsHistory}
            mvpHistory={oddsData.mvpOddsHistory}
            totalRounds={season.totalRounds}
            currentRound={season.currentRound}
            userClubName={state.userClub.name}
            leagueName={league?.koreanName}
            onClose={() => setLiveOddsOpen(false)}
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

      {matchdayRoomOpen && !state.storyMode && nextOpponent && (
        <MatchdayLockerTunnelView
          opponent={nextOpponent}
          opponentRoster={nextOpponentRoster}
          isHome={isNextHome}
          isFinal={isNextCupFinal}
          competitionLabel={
            isNextCupMatch && season.cup
              ? season.cup.meta.koreanName
              : league.koreanName
          }
          roundLabel={
            isNextCupMatch && pendingCupStage
              ? CUP_STAGE_LABELS[pendingCupStage]
              : `${nextRoundNumber}라운드`
          }
          headerAccent={isNextCupMatch ? 'cup' : 'league'}
          spotlight={nextMatchSpotlight}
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
          onSelectTactic={(tId) =>
            setNextMatchTactic(tId)
          }
          onChangeFormation={changeFormation}
          onSwapSquad={swapSquadPositions}
          onAutoOptimize={autoOptimizeLineup}
          onInspectPlayer={(p) => setInspectedPlayer({ playerId: p.id })}
          onClickOpponentPlayerName={(pid, ctx) =>
            setInspectedPlayer({
              playerId: pid,
              overrideContext: ctx ?? null,
            })
          }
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
