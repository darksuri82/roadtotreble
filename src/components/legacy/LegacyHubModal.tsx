import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  Crown,
  Globe,
  Landmark,
  Lock,
  Medal,
  RefreshCw,
  Swords,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  ALL_ACHIEVEMENTS,
  MINIGAME_100_GOALS_ACHIEVEMENT_ID,
} from '../../data/achievements';
import { FORMATIONS, formatFormationShort } from '../../data/formations';
import {
  buildUnifiedLeaderboard,
  ERA_BEST_XI_DREAM_TEAMS,
  HISTORICAL_BENCHMARK_TEAMS,
} from '../../data/historicalTeams';
import { formatManagerFitCount, MANAGER_TRAITS } from '../../data/managerTraits';
import { isTierRankingEligible } from '../../engine/clubTierEngine';
import {
  formatFfpScorePenaltyLabel,
  resolveFfpPenaltyTier,
} from '../../engine/budgetEngine';
import { calculateChemistry, calculateTeamRatings } from '../../engine/chemistryEngine';
import {
  getAchievementProgress,
  HOF_AUTO_INDUCTION_MIN_SCORE,
  reconstructHallOfFameSquad,
  shownScoreDetail,
} from '../../engine/legacyEngine';
import { TACTICS } from '../../engine/tacticEngine';
import {
  resolveGlobalEntryTeamStory,
  resolveHofTeamStory, groupScorerEntries } from '../../engine/teamStoryEngine';
import { loadMinigameTotalGoals } from '../../engine/titleMinigameStorage';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import {
  fetchAllTimeHofRankings,
  fetchWeeklyDailyRankings,
  formatKstDateTabLabel,
  formatKstDisplayDate,
  GLOBAL_ALL_TIME_TOP_LIMIT,
  GLOBAL_DAILY_TOP_LIMIT,
  GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT,
  GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT,
  GLOBAL_PAST_DAY_ARCHIVE_LIMIT,
  GLOBAL_WEEKLY_TOP_LIMIT,
  groupWeeklyDailyRankings,
  isHofEntryFromTodayKst,
  mergeWeeklyIntoAllTimeHofEntries,
  reconstructSquadFromGlobalRanking,
  validateDailyRankingEligibility,
  type WeeklyDailyRankingsBoard,
} from '../../services/globalRankingService';
import { type LegacyModalTab, useGame } from '../../store/GameContext';
import type {
  GlobalHofRankingEntry,
  HallOfFameEntry,
  HistoricalTeamEntry,
} from '../../types/legacy';
import type { Player } from '../../types/player';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { ClubTierBadge, PreviousRuleBadge } from '../club/ClubTierBadge';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PixelTrophySvg } from '../common/PixelTrophySvg';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { RankingListSkeleton } from '../common/Skeletons';
import { TeamIntroBanner, TeamStoryTab } from '../common/TeamStoryTab';
import { findCareerWithSquad } from '../dream/careerSquad';
import { DynastyRankingPanel } from './DynastyRankingPanel';
import { ManagerCareerBanner } from './ManagerCareerBanner';
import { MasteryCodexView } from './MasteryCodexView';
import { tidyScorerSummary } from '../../utils/goalAssistText';
import { josa } from '../../utils/josa';
import { formatManagerTitle } from '../../utils/managerTitle';
import { currentStageLabel } from '../../utils/matchStage';
import { historyVenueLabel } from '../../utils/matchVenue';
import { formatDecimal1 } from '../../utils/numberFormat';
import { effectiveTeamOvr } from '../../utils/teamOvr';

type HofFilterTab = 'all' | 'user' | 'small' | 'historical' | 'era_xi';
type HofSortBy = 'score' | 'date';
type HofDetailSubTab = 'squad' | 'story' | 'history';
type GlobalDetailSubTab = 'squad' | 'story';
type HofHistoryFilter = 'all' | 'league' | 'cup' | 'ucl';

function formatShortDate(iso: string): string {
  const kst = formatKstDisplayDate(iso);
  if (kst) return kst;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  } catch {
    return '';
  }
}

function getMedalBadgeClass(rank: number): string {
  if (rank === 1) {
    return 'bg-amber-400 text-slate-950';
  }
  if (rank === 2) {
    return 'bg-slate-300 text-slate-950';
  }
  if (rank === 3) {
    return 'bg-amber-600 text-slate-950';
  }
  return 'bg-raised text-slate-200 border border-line-strong';
}

export function LegacyHubModal() {
  const { legacyModalOpen, legacyModalInitialTab } = useGame();
  if (!legacyModalOpen) return null;
  return (
    <LegacyHubModalContent
      key={legacyModalInitialTab}
      initialTab={legacyModalInitialTab}
    />
  );
}

function LegacyHubModalContent({
  initialTab,
}: {
  initialTab: LegacyModalTab;
}) {
  const {
    state,
    legacyState,
    setLegacyModalOpen,
    removeHallOfFameEntry,
    openDreamMatch,
    openDreamMatchWithGlobalOpponent,
    submitHallOfFameEntryToGlobal,
    globalRankingsVersion,
  } = useGame();
  const cupBeatenIds = legacyState.mastery?.facts.cup.legendsBeaten ?? [];
  useBodyScrollLock(true);

  const [tab, setTab] = useState<LegacyModalTab>(initialTab);
  const hubTabStripRef = useRef<HTMLDivElement | null>(null);
  // v12.88 keep the active hub tab inside the 360px strip (the strip scrolls sideways)
  useEffect(() => {
    hubTabStripRef.current
      ?.querySelector<HTMLElement>(`[data-hub-tab="${tab}"]`)
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [tab]);
  const [hofFilter, setHofFilter] = useState<HofFilterTab>('all');
  const [sortBy, setSortBy] = useState<HofSortBy>('score');
  const [selectedEntry, setSelectedEntry] = useState<HallOfFameEntry | null>(
    null,
  );
  const [selectedHistorical, setSelectedHistorical] =
    useState<HistoricalTeamEntry | null>(null);
  const [selectedGlobal, setSelectedGlobal] =
    useState<GlobalHofRankingEntry | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);
  const [detailSubTab, setDetailSubTab] = useState<HofDetailSubTab>('squad');
  const [globalDetailSubTab, setGlobalDetailSubTab] =
    useState<GlobalDetailSubTab>('squad');
  const [historyFilter, setHistoryFilter] = useState<HofHistoryFilter>('all');
  const [achFilter, setAchFilter] = useState<'all' | 'unlocked' | 'locked'>(
    'all',
  );

  // Weekly KST Daily + Permanent All-Time TOP 30 Rankings state
  const [weeklyBoard, setWeeklyBoard] = useState<WeeklyDailyRankingsBoard>(() =>
    groupWeeklyDailyRankings([]),
  );
  const [allTimeEntries, setAllTimeEntries] = useState<GlobalHofRankingEntry[]>(
    [],
  );
  const [allTimeCutoff, setAllTimeCutoff] = useState<number | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(
    () => groupWeeklyDailyRankings([]).todayKey,
  );
  const [globalLoading, setGlobalLoading] = useState<boolean>(
    isSupabaseConfigured,
  );
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [challengeNotice, setChallengeNotice] = useState<string | null>(null);
  const [submittingRunId, setSubmittingRunId] = useState<string | null>(null);
  const [manualSubmitMsgByRunId, setManualSubmitMsgByRunId] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});

  const loadGlobalRankings = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setGlobalLoading(false);
      return;
    }
    setGlobalLoading(true);
    setGlobalError(null);
    const [res, allTimeRes] = await Promise.all([
      fetchWeeklyDailyRankings(),
      fetchAllTimeHofRankings(),
    ]);
    if (res.ok && res.weekly) {
      setWeeklyBoard(res.weekly);
      setSelectedDateKey((prev) =>
        prev === 'all_time' || prev === 'weekly' || res.weekly!.byDate[prev]
          ? prev
          : res.weekly!.todayKey,
      );
    }
    if (allTimeRes.ok || (res.ok && res.weekly)) {
      const mergedAllTime = mergeWeeklyIntoAllTimeHofEntries(
        allTimeRes.ok ? allTimeRes.entries : [],
        res.ok && res.weekly
          ? [...res.weekly.weeklyEntries, ...res.weekly.todayEntries]
          : [],
      );
      setAllTimeEntries(mergedAllTime.entries);
      setAllTimeCutoff(mergedAllTime.cutoffScore);
    }
    if (!res.ok && !allTimeRes.ok) {
      setGlobalError(
        res.error ?? allTimeRes.error ?? '랭킹을 불러오지 못했습니다.',
      );
    }
    setGlobalLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured) return;
    void Promise.all([
      fetchWeeklyDailyRankings(),
      fetchAllTimeHofRankings(),
    ]).then(([res, allTimeRes]) => {
      if (!active) return;
      if (res.ok && res.weekly) {
        setWeeklyBoard(res.weekly);
        setSelectedDateKey((prev) =>
          prev === 'all_time' || prev === 'weekly' || res.weekly!.byDate[prev]
            ? prev
            : res.weekly!.todayKey,
        );
      }
      if (allTimeRes.ok || (res.ok && res.weekly)) {
        const mergedAllTime = mergeWeeklyIntoAllTimeHofEntries(
          allTimeRes.ok ? allTimeRes.entries : [],
          res.ok && res.weekly
            ? [...res.weekly.weeklyEntries, ...res.weekly.todayEntries]
            : [],
        );
        setAllTimeEntries(mergedAllTime.entries);
        setAllTimeCutoff(mergedAllTime.cutoffScore);
        setGlobalError(null);
      } else {
        setGlobalError(
          res.error ?? allTimeRes.error ?? '랭킹을 불러오지 못했습니다.',
        );
      }
      setGlobalLoading(false);
    });
    return () => {
      active = false;
    };
  }, [globalRankingsVersion]);

  const isAllTimeView = selectedDateKey === 'all_time';
  const isWeeklyView = selectedDateKey === 'weekly';
  const activeDailyBucket =
    isAllTimeView || isWeeklyView
      ? null
      : (weeklyBoard.byDate[selectedDateKey] ??
        weeklyBoard.byDate[weeklyBoard.todayKey] ??
        weeklyBoard.buckets[0]);
  const globalEntries = isAllTimeView
    ? allTimeEntries
    : isWeeklyView
      ? weeklyBoard.weeklyEntries
      : (activeDailyBucket?.entries ?? []);
  const globalCutoff = isAllTimeView
    ? allTimeCutoff
    : isWeeklyView
      ? weeklyBoard.weeklyCutoffScore
      : (activeDailyBucket?.cutoffScore ?? null);
  const activeDailyLimit = isAllTimeView
    ? GLOBAL_ALL_TIME_TOP_LIMIT
    : isWeeklyView
      ? GLOBAL_WEEKLY_TOP_LIMIT
      : (activeDailyBucket?.limit ?? GLOBAL_DAILY_TOP_LIMIT);

  const localRunIds = useMemo(
    () => new Set(legacyState.hallOfFame.map((e) => e.runId ?? e.id)),
    [legacyState.hallOfFame],
  );

  const globalRankByRunId = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of weeklyBoard.todayEntries) map.set(g.runId, g.rank);
    return map;
  }, [weeklyBoard.todayEntries]);

  const hasPlayableChallengerSquad = useMemo(() => {
    return legacyState.hallOfFame.length > 0 || findCareerWithSquad(state) !== null;
  }, [legacyState.hallOfFame.length, state]);

  const handleChallengeGlobalTeam = useCallback(
    (entry: GlobalHofRankingEntry) => {
      if (!hasPlayableChallengerSquad) {
        setChallengeNotice(
          '선발 11명을 채운 팀이나 명예의 전당 기록이 있어야 붙을 수 있습니다.',
        );
        return;
      }
      setChallengeNotice(null);
      openDreamMatchWithGlobalOpponent(entry);
    },
    [hasPlayableChallengerSquad, openDreamMatchWithGlobalOpponent],
  );

  const handleManualGlobalSubmit = useCallback(
    async (entry: HallOfFameEntry) => {
      const runId = (entry.runId ?? entry.id).trim();
      setSubmittingRunId(runId);
      const res = await submitHallOfFameEntryToGlobal(entry, {
        triggerCelebration: false,
      });
      setSubmittingRunId(null);
      if (!res.ok) {
        setManualSubmitMsgByRunId((prev) => ({
          ...prev,
          [runId]: { ok: false, text: res.error ?? '등록하지 못했습니다.' },
        }));
        return;
      }
      const allTimeSuffix =
        res.allTimeEntered && res.allTimeRank
          ? ` · 역대 ${res.allTimeRank}위`
          : '';
      if (res.entered && res.rank !== null) {
        setManualSubmitMsgByRunId((prev) => ({
          ...prev,
          [runId]: {
            ok: true,
            text: res.alreadyExists
              ? `이미 등록한 시즌 · 오늘 ${res.rank}위${allTimeSuffix}`
              : `등록했습니다 · 오늘 ${res.rank}위${allTimeSuffix}`,
          },
        }));
        void loadGlobalRankings();
      } else if (res.allTimeEntered && res.allTimeRank) {
        setManualSubmitMsgByRunId((prev) => ({
          ...prev,
          [runId]: {
            ok: true,
            text: `등록했습니다 · 역대 ${res.allTimeRank}위`,
          },
        }));
        void loadGlobalRankings();
      } else if (res.alreadyExists) {
        setManualSubmitMsgByRunId((prev) => ({
          ...prev,
          [runId]: {
            ok: true,
            text: '이미 이번 주 랭킹에 등록된 시즌입니다.',
          },
        }));
        void loadGlobalRankings();
      } else {
        setManualSubmitMsgByRunId((prev) => ({
          ...prev,
          [runId]: {
            ok: false,
            text:
              res.cutoffScore !== null
                ? `오늘 ${GLOBAL_DAILY_TOP_LIMIT}위 점수(${res.cutoffScore.toLocaleString()}점)를 넘지 못했습니다.`
                : `오늘 TOP ${GLOBAL_DAILY_TOP_LIMIT}에 들지 못했습니다.`,
          },
        }));
      }
    },
    [submitHallOfFameEntryToGlobal, loadGlobalRankings],
  );

  const progress = useMemo(
    () => getAchievementProgress(legacyState),
    [legacyState],
  );

  const smallClubHof = useMemo(
    () => legacyState.hallOfFame.filter((e) => e.clubTier === 'small'),
    [legacyState.hallOfFame],
  );
  /** null on the tabs that mix in real clubs */
  const ownHofEntries =
    hofFilter === 'user' ? legacyState.hallOfFame : hofFilter === 'small' ? smallClubHof : null;

  const unifiedLeaderboard = useMemo(
    () =>
      hofFilter === 'era_xi'
        ? []
        : buildUnifiedLeaderboard({
            userEntries: hofFilter === 'small' ? smallClubHof : legacyState.hallOfFame,
            filter: hofFilter === 'small' ? 'user' : hofFilter,
            sortBy,
          }),
    [legacyState.hallOfFame, smallClubHof, hofFilter, sortBy],
  );

  const filteredAchievements = useMemo(() => {
    return ALL_ACHIEVEMENTS.filter((def) => {
      const isUnlocked = Boolean(legacyState.unlockedAchievements[def.id]);
      if (achFilter === 'unlocked') return isUnlocked;
      if (achFilter === 'locked') return !isUnlocked;
      return true;
    });
  }, [legacyState.unlockedAchievements, achFilter]);

  const historicalPitchData = useMemo(() => {
    if (!selectedHistorical || selectedHistorical.starters.length === 0) {
      return null;
    }
    const chem = calculateChemistry(
      selectedHistorical.formation,
      selectedHistorical.starters,
      selectedHistorical.defaultTactic,
      selectedHistorical.managerTraitId,
      selectedHistorical.managerRating,
    );
    const effectiveStarterOvr = effectiveTeamOvr(
      calculateTeamRatings(
        selectedHistorical.formation,
        selectedHistorical.starters,
        chem.total,
        selectedHistorical.managerTraitId,
        chem.slotSynergies,
        selectedHistorical.defaultTactic,
      ),
    );
    return {
      chem,
      effectiveStarterOvr,
    };
  }, [selectedHistorical]);

  const userEntryPitchData = useMemo(() => {
    if (!selectedEntry) return null;
    const hasSquadData =
      (selectedEntry.fullStarters && selectedEntry.fullStarters.length > 0) ||
      (selectedEntry.starters && selectedEntry.starters.length > 0);
    if (!hasSquadData) return null;

    const reconstructed = reconstructHallOfFameSquad(selectedEntry);
    if (reconstructed.starters.length === 0) return null;

    const mgrRating = selectedEntry.managerRating ?? 88;
    const chem = calculateChemistry(
      selectedEntry.formation,
      reconstructed.starters,
      selectedEntry.defaultTactic,
      selectedEntry.managerTraitId,
      mgrRating,
      { userClubName: selectedEntry.userClub.name },
    );
    const slotSyns = Object.values(chem.slotSynergies);
    const avgSynBonus =
      slotSyns.length > 0
        ? slotSyns.reduce((sum, s) => sum + s.totalBonus, 0) / slotSyns.length
        : 0;
    const effectiveStarterOvr = effectiveTeamOvr(
      calculateTeamRatings(
        selectedEntry.formation,
        reconstructed.starters,
        chem.total,
        selectedEntry.managerTraitId,
        chem.slotSynergies,
        selectedEntry.defaultTactic,
      ),
    );
    const statsById = new Map(
      [...selectedEntry.starters, ...selectedEntry.bench].map((m) => [m.id, m]),
    );
    return {
      starters: reconstructed.starters,
      bench: reconstructed.bench.filter((p): p is Player => p !== null),
      chem,
      avgSynBonus: Math.round(avgSynBonus * 10) / 10,
      effectiveStarterOvr,
      statsById,
    };
  }, [selectedEntry]);

  const globalPitchData = useMemo(() => {
    if (!selectedGlobal) return null;
    const { starters, bench } = reconstructSquadFromGlobalRanking(selectedGlobal);
    if (starters.length === 0) return null;
    const chem = calculateChemistry(
      selectedGlobal.formation,
      starters,
      selectedGlobal.defaultTactic,
      selectedGlobal.managerTraitId,
      selectedGlobal.managerRating,
      { userClubName: selectedGlobal.clubProfile?.name || selectedGlobal.clubName },
    );
    const slotSyns = Object.values(chem.slotSynergies);
    const avgSynBonus =
      slotSyns.length > 0
        ? slotSyns.reduce((sum, s) => sum + s.totalBonus, 0) / slotSyns.length
        : 0;
    const effectiveStarterOvr = effectiveTeamOvr(
      calculateTeamRatings(
        selectedGlobal.formation,
        starters,
        chem.total,
        selectedGlobal.managerTraitId,
        chem.slotSynergies,
        selectedGlobal.defaultTactic,
      ),
    );
    const statsById = new Map(
      [
        ...(selectedGlobal.squadSnapshot?.starters ?? []),
        ...(selectedGlobal.squadSnapshot?.bench ?? []),
      ].map((m) => [m.id, m]),
    );
    return {
      starters,
      bench,
      chem,
      avgSynBonus: Math.round(avgSynBonus * 10) / 10,
      effectiveStarterOvr,
      statsById,
    };
  }, [selectedGlobal]);

  const isViewingDetail = Boolean(selectedEntry || selectedHistorical);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // v12.88 the selected ranking tab is scrolled into view on a phone (it could sit past the edge)
  const rankingTabsRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const strip = rankingTabsRef.current;
    if (!strip) return;
    const active = strip.querySelector<HTMLElement>('[aria-selected="true"]');
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedDateKey, tab]);
  const legacyTabs = useMemo<readonly LegacyModalTab[]>(
    () => ['hof', 'global_top15', 'dynasty_ranking', 'achievements', 'mastery'],
    [],
  );

  const handleLegacyTabChange = useCallback((nextTab: LegacyModalTab) => {
    setTab(nextTab);
    setSelectedEntry(null);
    setSelectedHistorical(null);
    setSelectedGlobal(null);
    setChallengeNotice(null);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);

  // v12.88 a detail opens at its top (title and back button in view); back returns to the card it came from
  const listScrollTopRef = useRef(0);
  const openDetailAtTop = useCallback((open: () => void) => {
    listScrollTopRef.current = scrollRef.current?.scrollTop ?? 0;
    open();
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);
  const backToList = useCallback((close: () => void) => {
    close();
    const restore = listScrollTopRef.current;
    window.requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = restore;
    });
  }, []);

  const handleLegacyEscape = useCallback(() => {
    if (selectedEntry || selectedHistorical || selectedGlobal) {
      backToList(() => {
        setSelectedEntry(null);
        setSelectedHistorical(null);
        setSelectedGlobal(null);
      });
      return;
    }
    setLegacyModalOpen(false);
  }, [selectedEntry, selectedHistorical, selectedGlobal, setLegacyModalOpen, backToList]);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: legacyTabs,
    activeTab: tab,
    onChangeTab: handleLegacyTabChange,
    enabled: !inspectedPlayer,
    isModal: true,
    containerRef: panelRef,
    scrollContainerRef: scrollRef,
    onEscape: handleLegacyEscape,
  });

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      onClick={() => setLegacyModalOpen(false)}
    >
      <div
        ref={panelRef}
        {...swipeHandlers}
        onClick={(e) => e.stopPropagation()}
        className="modal-panel flex w-full max-w-5xl h-[min(90dvh,820px)] flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex shrink-0 flex-col gap-1 border-b border-line px-4 pt-3 lg:flex-row lg:items-end lg:justify-between lg:gap-4">
          <div className="flex items-center justify-between gap-2 min-w-0 lg:pb-2.5">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h2 className="modal-title modal-title--gold">
                    명예의 전당
                  </h2>
                  <InfoHelpButton
                    title="명예의 전당과 랭킹 기준"
                    align="left"
                    guideTab="legacy"
                    guideSection="guide-legacy-hof"
                    items={[
                      `명예의 전당(시즌 1): ${HOF_AUTO_INDUCTION_MIN_SCORE.toLocaleString()}점 이상, S+ 등급, UCL 우승, 트레블 중 하나면 자동으로 오릅니다. 나머지는 결산 화면에서 직접 올립니다.`,
                      `글로벌 랭킹(시즌 1): 역대 TOP ${GLOBAL_ALL_TIME_TOP_LIMIT} · 주간 TOP ${GLOBAL_WEEKLY_TOP_LIMIT} · 일일 TOP ${GLOBAL_DAILY_TOP_LIMIT} · 지난 날짜 TOP ${GLOBAL_PAST_DAY_ARCHIVE_LIMIT}`,
                      `왕조 랭킹(3시즌 완주): 주간 TOP ${GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}(월요일 0시 초기화) · 역대 TOP ${GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT} · 시즌 1 랭킹과 따로 집계`,
                      '시즌 1부터 5대 리그 선수를 모두 넣고 드래프트한 스몰클럽 커리어만 글로벌 랭킹에 오릅니다. 중위권·빅클럽이나 일부 리그만 고른 기록은 내 명예의 전당에 남습니다.',
                      '체급 규정이 생기기 전에 오른 글로벌 기록은 정리했습니다. 내 명예의 전당 기록은 그대로입니다.',
                    ]}
                  />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums truncate">
                  내 기록 {legacyState.hallOfFame.length} · 역대 강팀{' '}
                  {HISTORICAL_BENCHMARK_TEAMS.length} · 업적{' '}
                  <span className="font-bold text-amber-300">
                    {progress.unlocked}/{progress.total}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLegacyModalOpen(false)}
              className="modal-close lg:hidden shrink-0"
              aria-label="닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-end gap-2 min-w-0">
            <div
              ref={hubTabStripRef}
              className="-mb-px flex flex-1 lg:flex-initial items-center gap-3.5 sm:gap-4 overflow-x-auto max-sm:[mask-image:linear-gradient(to_right,#000_85%,transparent)] max-sm:pr-12 max-sm:scroll-pr-12"
            >
              <button
                type="button"
                data-hub-tab="hof"
                onClick={() => handleLegacyTabChange('hof')}
                className={`inline-flex min-h-[38px] shrink-0 items-center border-b-2 px-0.5 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  tab === 'hof'
                    ? 'border-emerald-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Landmark className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                명예의 전당
              </button>
              <button
                id="legacy-tab-global-top15"
                type="button"
                data-hub-tab="global_top15"
                onClick={() => handleLegacyTabChange('global_top15')}
                className={`inline-flex min-h-[38px] shrink-0 items-center border-b-2 px-0.5 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  tab === 'global_top15'
                    ? 'border-sky-400 text-sky-200'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Globe className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                글로벌 랭킹
              </button>
              <button
                id="legacy-tab-dynasty-ranking"
                type="button"
                data-hub-tab="dynasty_ranking"
                onClick={() => handleLegacyTabChange('dynasty_ranking')}
                className={`inline-flex min-h-[38px] shrink-0 items-center border-b-2 px-0.5 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  tab === 'dynasty_ranking'
                    ? 'border-amber-400 text-amber-200'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Crown className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                왕조 랭킹
              </button>
              <button
                type="button"
                data-hub-tab="achievements"
                onClick={() => handleLegacyTabChange('achievements')}
                className={`inline-flex min-h-[38px] shrink-0 items-center border-b-2 px-0.5 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  tab === 'achievements'
                    ? 'border-amber-400 text-amber-200'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Award className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                업적 ({progress.unlocked}/{progress.total})
              </button>
              <button
                type="button"
                data-hub-tab="mastery"
                onClick={() => handleLegacyTabChange('mastery')}
                className={`inline-flex min-h-[38px] shrink-0 items-center border-b-2 px-0.5 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  tab === 'mastery'
                    ? 'border-amber-400 text-amber-200'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Medal className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                마스터리 도감
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLegacyModalOpen(false)}
              className="modal-close hidden lg:inline-flex shrink-0 mb-1.5"
              aria-label="닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div
          ref={scrollRef}
          data-swipe-body
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5"
        >
          {tab === 'dynasty_ranking' && <DynastyRankingPanel />}

          {tab === 'mastery' && <MasteryCodexView />}

          {tab === 'hof' && !isViewingDetail && (
            <div className="space-y-4">
              <ManagerCareerBanner profile={legacyState.careerProfile} />
              {/* Filter Tabs: All (User + Historical) | User Only | Historical Benchmark */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-line bg-canvas p-0.5">
                  {(
                    [
                      [
                        'all',
                        `전체 (${legacyState.hallOfFame.length + HISTORICAL_BENCHMARK_TEAMS.length})`,
                      ],
                      ['user', `내 기록 (${legacyState.hallOfFame.length})`],
                      ['small', `스몰클럽 (${smallClubHof.length})`],
                      [
                        'historical',
                        `역대 강팀 (${HISTORICAL_BENCHMARK_TEAMS.length})`,
                      ],
                      [
                        'era_xi',
                        `연도별 베스트 11 (${ERA_BEST_XI_DREAM_TEAMS.length})`,
                      ],
                    ] as [HofFilterTab, string][]
                  ).map(([fid, label]) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => {
                        setHofFilter(fid);
                        if (fid !== 'user' && fid !== 'small') setSortBy('score');
                      }}
                      className={`min-h-9 rounded-md px-2.5 py-1 text-xs font-bold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        hofFilter === fid
                          ? fid === 'era_xi'
                            ? 'bg-cyan-500/15 text-cyan-200'
                            : fid === 'small'
                              ? 'bg-amber-500/15 text-amber-200'
                              : 'bg-hover text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {ownHofEntries !== null && ownHofEntries.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSortBy('score')}
                      className={`min-h-9 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        sortBy === 'score'
                          ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                          : 'border-line text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      점수순
                    </button>
                    <button
                      type="button"
                      onClick={() => setSortBy('date')}
                      className={`min-h-9 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        sortBy === 'date'
                          ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-300'
                          : 'border-line text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      최근순
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-400 break-keep">
                {hofFilter === 'era_xi'
                  ? `1960년대부터 2010년대까지 시대별 베스트 11 ${ERA_BEST_XI_DREAM_TEAMS.length}팀입니다. 명단을 보고 드림 매치로 바로 붙어 볼 수 있습니다.`
                  : hofFilter === 'user'
                    ? '내가 마친 시즌만 모았습니다. 점수 기준은 역대 강팀과 같습니다.'
                    : hofFilter === 'small'
                      ? '스몰클럽으로 마친 시즌만 모아 순위를 매깁니다.'
                      : hofFilter === 'historical'
                        ? `실제 역대 강팀 ${HISTORICAL_BENCHMARK_TEAMS.length}팀입니다. 당시 리그 수준을 감안해 점수를 매겼습니다.`
                        : `내 팀과 역대 강팀 ${HISTORICAL_BENCHMARK_TEAMS.length}팀을 같은 점수 기준으로 줄 세웠습니다.`}
              </p>

              {hofFilter === 'era_xi' ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {ERA_BEST_XI_DREAM_TEAMS.map((eraTeam) => {
                    const dreamRec = legacyState.dreamMatchRecords?.[eraTeam.id];
                    return (
                      <div
                        key={eraTeam.id}
                        className="group relative flex flex-col justify-between rounded-lg border border-cyan-500/30 bg-panel p-4 transition-colors duration-150 hover:border-cyan-400/55"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-raised">
                              <JerseySvg
                                primaryColor={eraTeam.userClub.primaryColor}
                                secondaryColor={eraTeam.userClub.secondaryColor}
                                pattern={eraTeam.userClub.pattern}
                                label={eraTeam.userClub.shortName}
                                size={34}
                              />
                              <span className="absolute -top-2 -left-2 flex h-5 min-w-[26px] items-center justify-center rounded border border-cyan-400/50 bg-raised px-1 text-[10px] font-black text-cyan-200 tabular-nums">
                                {eraTeam.seasonLabel}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="min-w-0 break-keep text-sm font-black text-white">
                                  {eraTeam.displayName}
                                </span>
                                {dreamRec && dreamRec.wins > 0 && (
                                  <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                                    내 전적 {dreamRec.wins}승 {dreamRec.losses}패
                                  </span>
                                )}
                                {!dreamRec?.wins && cupBeatenIds.includes(eraTeam.id) && (
                                  <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                                    토너먼트 승리
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 break-keep text-[11px] font-semibold text-cyan-200/90">
                                {eraTeam.nickname}
                              </div>
                              <div className="mt-0.5 break-keep text-[11px] text-slate-300 tabular-nums">
                                {eraTeam.managerName} · 감독 OVR {eraTeam.managerRating}
                              </div>
                              <div className="mt-0.5 break-keep text-[11px] text-slate-400 tabular-nums">
                                {formatFormationShort(eraTeam.formation)} · 선발 OVR{' '}
                                <strong className="text-white">{formatDecimal1(eraTeam.teamAvgOvr)}</strong>
                              </div>
                            </div>
                          </div>
                        </div>

                        <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400 break-keep">
                          {eraTeam.summaryNote}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                          <span className="text-[10px] text-slate-400">
                            선발 {eraTeam.starters.length}명 · 벤치 {eraTeam.bench.length}명 · 케미{' '}
                            <strong className="text-emerald-300">{eraTeam.chemistry}</strong>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetailAtTop(() => setSelectedHistorical(eraTeam))}
                              className="btn-ghost min-h-9 px-2.5 py-1 text-[11px]"
                            >
                              스쿼드 보기
                            </button>
                            <button
                              type="button"
                              onClick={() => openDreamMatch(eraTeam.id)}
                              className="btn-ghost min-h-9 border-cyan-400/50 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-500/10"
                            >
                              <Swords className="h-3 w-3" />
                              도전하기
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : unifiedLeaderboard.length === 0 ? (
                <div className="empty-state py-10">
                  <Trophy className="mb-1 h-8 w-8 text-slate-600" />
                  <p className="text-sm font-bold text-slate-300">
                    {hofFilter === 'small'
                      ? '아직 등록한 스몰클럽 시즌이 없습니다.'
                      : '아직 명예의 전당에 오른 시즌이 없습니다.'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {hofFilter === 'small'
                      ? '결산 화면의 [명예의 전당 수동 등록]을 누르면 여기에 쌓입니다.'
                      : `시즌 점수 ${HOF_AUTO_INDUCTION_MIN_SCORE.toLocaleString()}점 이상은 자동으로 오릅니다. 모자란 시즌은 결산 화면에서 직접 올리세요.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLegacyModalOpen(false);
                      if (state.phase === 'title') {
                        window.requestAnimationFrame(() => document.getElementById('title-start-btn')?.focus());
                      }
                    }}
                    className="btn-ghost mt-3 min-h-9 px-3 py-1.5 text-xs"
                  >
                    {state.phase === 'title' ? '새 커리어 시작' : '시즌 이어가기'}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {unifiedLeaderboard.map((row, idx) => {
                    const rankNum = idx + 1;

                    if (row.source === 'historical' && row.historicalEntry) {
                      const h = row.historicalEntry;
                      const dreamRec = legacyState.dreamMatchRecords?.[h.id];
                      return (
                        <div
                          key={h.id}
                          className="group relative flex flex-col justify-between rounded-lg border border-amber-500/25 bg-panel p-4 transition-colors duration-150 hover:border-amber-400/40"
                        >
                          {/* phones: the name over its tags, then the lines across the whole card, below the shirt and the score */}
                          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2 sm:gap-x-2.5 sm:grid-rows-[auto_1fr]">
                            <div className="flex gap-2.5 sm:row-span-2">
                              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-raised">
                                <JerseySvg
                                  primaryColor={h.userClub.primaryColor}
                                  secondaryColor={h.userClub.secondaryColor}
                                  pattern={h.userClub.pattern}
                                  label={h.userClub.shortName}
                                  size={34}
                                />
                                <span
                                  className={`absolute -top-2 -left-2 flex h-5 min-w-[20px] items-center justify-center rounded-md px-1 text-[10px] font-black ${
                                    rankNum <= 3
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-raised text-slate-200 border border-line-strong'
                                  }`}
                                >
                                  {rankNum}
                                </span>
                              </div>

                              <div className="hidden sm:flex h-12 w-10 shrink-0 items-center justify-center rounded-md bg-raised">
                                <PixelManagerAvatar
                                  avatar={h.managerAvatar}
                                  clubPrimaryColor={h.userClub.primaryColor}
                                  clubSecondaryColor={h.userClub.secondaryColor}
                                  size={30}
                                />
                              </div>
                            </div>

                            <div className="flex min-w-0 flex-wrap content-center items-center gap-1.5">
                              {hofFilter === 'all' && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/35">
                                  역대 강팀
                                </span>
                              )}
                              <h3 className="min-w-0 break-keep text-sm font-black text-white max-sm:order-first max-sm:basis-full max-sm:tracking-tight">
                                {h.displayName}
                              </h3>
                              {h.isTreble && (
                                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                                  트레블
                                </span>
                              )}
                              {dreamRec && dreamRec.wins > 0 && (
                                <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                                  내 전적 {dreamRec.wins}승 {dreamRec.losses}패
                                </span>
                              )}
                              {!dreamRec?.wins && cupBeatenIds.includes(h.id) && (
                                <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                                  토너먼트 승리
                                </span>
                              )}
                            </div>

                            <div className="text-right sm:row-span-2">
                              <div className="text-xs font-bold text-amber-400">
                                {h.seasonScore.grade} 등급
                              </div>
                              <div className="font-display text-lg font-black text-white tabular-nums">
                                {h.seasonScore.totalScore.toLocaleString()}
                              </div>
                            </div>

                            <div className="col-span-3 mt-1.5 sm:col-span-1 sm:col-start-2 sm:mt-0">
                              <p className="mt-0.5 break-keep text-[11px] font-semibold text-amber-200/90">
                                {h.nickname}
                              </p>
                              <p className="mt-0.5 break-keep text-[11px] text-slate-300 tabular-nums">
                                {h.managerName} · 감독 OVR {h.managerRating}
                              </p>
                              <p className="mt-0.5 break-keep text-[11px] text-slate-400 tabular-nums">
                                {h.leagueKoreanName} {h.leaguePoints}점 · UCL {h.uclResultLabel}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                            <div className="flex flex-wrap gap-1">
                              {h.trophies.slice(0, 3).map((tr) => (
                                <span
                                  key={tr}
                                  className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200/90"
                                >
                                  {tr}
                                </span>
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openDetailAtTop(() => setSelectedHistorical(h))}
                                className="btn-ghost min-h-9 px-2.5 py-1 text-xs"
                              >
                                스쿼드 보기
                              </button>
                              <button
                                type="button"
                                onClick={() => openDreamMatch(h.id)}
                                className="btn-ghost min-h-9 border-amber-400/40 px-2.5 py-1 text-xs text-amber-200"
                              >
                                <Swords className="h-3 w-3" />
                                <span>도전하기</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const entry = row.userEntry!;
                    const trait = entry.managerTraitId
                      ? MANAGER_TRAITS[entry.managerTraitId]
                      : null;

                    return (
                      <div
                        key={entry.id}
                        className="group relative flex flex-col justify-between rounded-lg border border-emerald-500/30 bg-panel p-4 transition-colors duration-150 hover:border-emerald-500/50"
                      >
                        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2 sm:gap-x-2.5 sm:grid-rows-[auto_1fr]">
                          <div className="flex gap-2.5 sm:row-span-2">
                            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-raised">
                              <JerseySvg
                                primaryColor={entry.userClub.primaryColor}
                                secondaryColor={entry.userClub.secondaryColor}
                                pattern={entry.userClub.pattern}
                                size={34}
                              />
                              <span
                                className={`absolute -top-2 -left-2 flex h-5 min-w-[20px] items-center justify-center rounded-md px-1 text-[10px] font-black ${
                                  rankNum <= 3
                                    ? 'bg-emerald-400 text-slate-950'
                                    : 'bg-raised text-emerald-300 border border-emerald-500/40'
                                }`}
                              >
                                {rankNum}
                              </span>
                            </div>

                            {entry.managerAvatar && (
                              <div className="hidden sm:flex h-12 w-10 shrink-0 items-center justify-center rounded-md bg-raised">
                                <PixelManagerAvatar
                                  avatar={entry.managerAvatar}
                                  clubPrimaryColor={entry.userClub.primaryColor}
                                  clubSecondaryColor={entry.userClub.secondaryColor}
                                  size={30}
                                />
                              </div>
                            )}
                          </div>

                          <div className="flex min-w-0 flex-wrap content-center items-center gap-1.5">
                            {hofFilter === 'all' && (
                              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/40">
                                내 팀
                              </span>
                            )}
                            <h3 className="min-w-0 break-keep text-sm font-black text-white max-sm:order-first max-sm:basis-full max-sm:tracking-tight">
                              {entry.userClub.name}
                            </h3>
                            <ClubTierBadge tier={entry.clubTier} />
                            {entry.isTreble && (
                              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                                트레블
                              </span>
                            )}
                          </div>

                          <div className="text-right sm:row-span-2">
                            <div className="text-xs font-bold text-emerald-400">
                              {entry.seasonScore.grade} 등급
                            </div>
                            <div className="font-display text-lg font-black text-white tabular-nums">
                              {entry.seasonScore.totalScore.toLocaleString()}
                            </div>
                          </div>

                          <div className="col-span-3 mt-1.5 sm:col-span-1 sm:col-start-2 sm:mt-0">
                            <p className="mt-0.5 text-[11px] text-slate-300 break-keep">
                              {entry.managerName ? `${formatManagerTitle(entry.managerName)} · ` : ''}
                              {entry.leagueKoreanName} {entry.finalLeagueRank}위 ({entry.leagueRecord} · {entry.leaguePoints}점)
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-300 break-keep">
                              {entry.cupName} {entry.cupResultLabel} · UCL {entry.uclResultLabel}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-400 break-keep tabular-nums">
                              <span className={isHofEntryFromTodayKst(entry) ? 'font-bold text-sky-300' : ''}>
                                {isHofEntryFromTodayKst(entry) ? '오늘' : formatShortDate(entry.completedAt)}
                              </span>{' '}
                              · 선발 OVR {formatDecimal1(entry.teamAvgOvr)} · 케미 {entry.chemistry}
                              {trait ? ` · ${trait.name}` : ''}
                            </p>
                          </div>
                        </div>

                        {(entry.trophies.length > 0 || entry.ballonDorIsUser) && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {entry.trophies.map((tr) => (
                              <span
                                key={tr}
                                className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300"
                              >
                                {tr}
                              </span>
                            ))}
                            {entry.ballonDorIsUser && entry.ballonDorWinnerName && (
                              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                발롱도르 {entry.ballonDorWinnerName}
                              </span>
                            )}
                          </div>
                        )}

                        {(() => {
                          const entryRunId = (entry.runId ?? entry.id).trim();
                          const globalRank = globalRankByRunId.get(entryRunId);
                          const submitMsg = manualSubmitMsgByRunId[entryRunId];
                          const isSubmitting = submittingRunId === entryRunId;
                          const dailyEligibility = validateDailyRankingEligibility(entry);
                          return (
                            <div className="mt-3 space-y-2 border-t border-line pt-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="truncate text-[11px] text-slate-400">
                                  에이스 <strong className="text-slate-200">{tidyScorerSummary(entry.topScorerSummary)}</strong>
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isSupabaseConfigured && (
                                    globalRank ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTab('global_top15');
                                          setSelectedDateKey(weeklyBoard.todayKey);
                                          setSelectedEntry(null);
                                          setSelectedHistorical(null);
                                          setSelectedGlobal(null);
                                        }}
                                        className="btn-ghost border-sky-400/40 text-sky-300 hover:bg-sky-500/10 min-h-9 px-2 py-1 text-[11px]"
                                      >
                                        <Globe className="h-3 w-3" />
                                        <span>오늘 {globalRank}위</span>
                                      </button>
                                    ) : dailyEligibility.eligible ? (
                                      <button
                                        type="button"
                                        disabled={isSubmitting}
                                        onClick={() => void handleManualGlobalSubmit(entry)}
                                        className="btn-ghost border-sky-400/40 text-sky-200 hover:bg-sky-500/10 min-h-9 px-2 py-1 text-[11px]"
                                        title={`오늘 마친 시즌만 일일 TOP ${GLOBAL_DAILY_TOP_LIMIT}에 올릴 수 있습니다`}
                                      >
                                        <Upload className="h-3 w-3" />
                                        <span>{isSubmitting ? '올리는 중' : '일일 랭킹 등록'}</span>
                                      </button>
                                    ) : (
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold whitespace-nowrap ${
                                          dailyEligibility.code === 'partial_pool'
                                            ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                                            : 'border-line-strong bg-panel text-slate-500'
                                        }`}
                                        title={dailyEligibility.reason}
                                      >
                                        <Lock className="h-2.5 w-2.5 shrink-0" />
                                        <span>
                                          {dailyEligibility.code === 'club_tier'
                                            ? '랭킹은 스몰클럽 전용'
                                            : dailyEligibility.code === 'partial_pool'
                                              ? '5대 리그 미포함'
                                              : dailyEligibility.code === 'story_mode'
                                                ? '스토리 모드 기록'
                                                : dailyEligibility.code === 'integrity'
                                                  ? '등록할 수 없음'
                                                  : '지난 기록이라 등록할 수 없음'}
                                        </span>
                                      </span>
                                    )
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openDetailAtTop(() => {
                                        setDetailSubTab('squad');
                                        setHistoryFilter('all');
                                        setSelectedEntry(entry);
                                      })
                                    }
                                    className="btn-ghost border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/10 min-h-9 px-2.5 py-1 text-xs"
                                  >
                                    상세 보기
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeHallOfFameEntry(entry.id)}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors duration-150 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                                    title="기록 삭제"
                                    aria-label={`${entry.userClub.name} 기록 삭제`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              {submitMsg && (
                                <div
                                  className={`text-[11px] font-semibold ${
                                    submitMsg.ok ? 'text-emerald-300' : 'text-slate-400'
                                  }`}
                                >
                                  {submitMsg.text}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* HISTORICAL TEAM BENCHMARK DETAIL VIEW */}
          {tab === 'hof' && selectedHistorical && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => backToList(() => setSelectedHistorical(null))}
                  className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
                >
                  ← 목록으로
                </button>
                <button
                  type="button"
                  onClick={() => openDreamMatch(selectedHistorical.id)}
                  className="btn-primary min-h-9 px-4 py-2 text-xs"
                >
                  <Swords className="h-4 w-4" />
                  <span>도전하기</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-400/30 bg-panel p-4 sm:p-5">
                <div className="flex items-center gap-4">
                  <JerseySvg
                    primaryColor={selectedHistorical.userClub.primaryColor}
                    secondaryColor={selectedHistorical.userClub.secondaryColor}
                    pattern={selectedHistorical.userClub.pattern}
                    label={selectedHistorical.userClub.shortName}
                    size={56}
                  />
                  <div className="hidden sm:flex h-16 w-14 shrink-0 items-center justify-center rounded-md bg-raised">
                    <PixelManagerAvatar
                      avatar={selectedHistorical.managerAvatar}
                      clubPrimaryColor={selectedHistorical.userClub.primaryColor}
                      clubSecondaryColor={selectedHistorical.userClub.secondaryColor}
                      size={44}
                    />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {/* v12.88 an era all-star XI never played a season: its own badge, and no league record */}
                      {selectedHistorical.id.startsWith('era-') ? (
                        <span className="rounded bg-cyan-500/15 px-2 py-0.5 text-[10px] font-black text-cyan-200 border border-cyan-500/35">
                          연도별 베스트 11
                        </span>
                      ) : (
                        <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-300 border border-amber-500/35">
                          역대 강팀
                        </span>
                      )}
                      <h3 className="text-xl font-black text-white">
                        {selectedHistorical.displayName}
                      </h3>
                      <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-xs font-black text-amber-300">
                        {selectedHistorical.seasonScore.grade} (
                        {selectedHistorical.seasonScore.totalScore.toLocaleString()}점)
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-amber-200 break-keep">
                      {selectedHistorical.managerName} · 감독 OVR {selectedHistorical.managerRating} ·{' '}
                      {MANAGER_TRAITS[selectedHistorical.managerTraitId].name} ·{' '}
                      {selectedHistorical.nickname}
                    </p>
                    {!selectedHistorical.id.startsWith('era-') && (
                    <p className="mt-1 text-xs text-slate-300 break-keep">
                      {selectedHistorical.leagueKoreanName} {selectedHistorical.leagueTotalRounds}라운드{' '}
                      {selectedHistorical.isLeagueChampion
                        ? `${selectedHistorical.leaguePoints}점 우승`
                        : `${selectedHistorical.finalLeagueRank}위 (${selectedHistorical.leaguePoints}점)`}{' '}
                      ({selectedHistorical.leagueRecord},{' '}
                      {selectedHistorical.goalsFor}득점 {selectedHistorical.goalsAgainst}실점) ·{' '}
                      {selectedHistorical.cupName} {selectedHistorical.cupResultLabel} · UCL{' '}
                      {selectedHistorical.uclResultLabel}
                    </p>
                    )}
                    <p className="mt-1 text-[11px] text-emerald-300 font-semibold tabular-nums break-keep">
                      선발 OVR {formatDecimal1(selectedHistorical.teamAvgOvr)} · 케미{' '}
                      {selectedHistorical.chemistry} · 감독 궁합{' '}
                      {selectedHistorical.managerSynergyCount}명 (+
                      {selectedHistorical.avgSynergyOvrBonus.toFixed(1)} OVR)
                    </p>
                    <p className="mt-1.5 text-xs text-slate-400 leading-relaxed break-keep">
                      {selectedHistorical.summaryNote} {selectedHistorical.managerStyleNote}
                    </p>
                  </div>
                </div>
              </div>

              {/* Trophies */}
              <div className="flex flex-wrap gap-2">
                {selectedHistorical.trophies.map((tr) => (
                  <span
                    key={tr}
                    className="rounded-md border border-amber-400/30 bg-amber-500/[0.07] px-2.5 py-0.5 text-xs font-bold text-amber-200"
                  >
                    {tr}
                  </span>
                ))}
                {selectedHistorical.ballonDorWinnerName && (
                  <span className="rounded-md border border-amber-400/30 bg-amber-500/[0.07] px-2.5 py-0.5 text-xs font-bold text-amber-200">
                    발롱도르 {selectedHistorical.ballonDorWinnerName}
                  </span>
                )}
              </div>

              {/* Same Fair Season Score Breakdown (8 Columns including Squad Craft & Manager Synergy) */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
                {[
                  { label: '리그 환산 승점', val: selectedHistorical.seasonScore.leagueConvertedScore },
                  {
                    label:
                      typeof selectedHistorical.seasonScore.leagueDifficultyFactor === 'number'
                        ? `리그 순위 (×${selectedHistorical.seasonScore.leagueDifficultyFactor.toFixed(2)})`
                        : '리그 순위',
                    val: selectedHistorical.seasonScore.leagueRankBonus,
                    sub:
                      typeof selectedHistorical.seasonScore.leagueStrengthAvg === 'number'
                        ? `${selectedHistorical.seasonScore.leagueStrengthEraLabel ?? '당시 리그'} ${selectedHistorical.seasonScore.leagueStrengthAvg.toFixed(1)}`
                        : undefined,
                  },
                  { label: '자국 컵', val: selectedHistorical.seasonScore.cupBonus },
                  { label: '챔피언스리그', val: selectedHistorical.seasonScore.uclBonus },
                  { label: '우승·대기록', val: selectedHistorical.seasonScore.honorsBonus },
                  { label: '스쿼드·감독 궁합', val: selectedHistorical.seasonScore.squadCraftBonus ?? 0 },
                  { label: '언더독 보너스', val: selectedHistorical.seasonScore.underdogBonus },
                  { label: '개인 수상', val: selectedHistorical.seasonScore.awardsBonus ?? 0 },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-line bg-canvas p-2.5 text-center"
                  >
                    <div className="text-[10px] text-slate-400">{item.label}</div>
                    <div className="mt-1 font-mono text-sm font-black text-amber-300">
                      +{item.val.toLocaleString()}
                    </div>
                    {item.sub && (
                      <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums truncate">
                        {item.sub}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Detailed Breakdown Chips */}
              <div className="space-y-1.5">
                {selectedHistorical.seasonScore.honorsBonusDetails &&
                  selectedHistorical.seasonScore.honorsBonusDetails.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
                      <span className="font-bold text-amber-300">우승·대기록 가산점:</span>
                      {selectedHistorical.seasonScore.honorsBonusDetails.map((d) => (
                        <span
                          key={d}
                          className="rounded bg-raised px-2 py-0.5 font-semibold"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  )}

                {selectedHistorical.seasonScore.squadCraftDetails &&
                  selectedHistorical.seasonScore.squadCraftDetails.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-emerald-500/10 px-3.5 py-2 text-[11px] text-emerald-200">
                      <span className="font-bold text-emerald-300 whitespace-nowrap">전력·케미·감독 궁합:</span>
                      {selectedHistorical.seasonScore.squadCraftDetails.map((d) => (
                        <span
                          key={d}
                          className="rounded bg-raised px-2 py-0.5 font-semibold"
                        >
                          {shownScoreDetail(d)}
                        </span>
                      ))}
                    </div>
                  )}

                {selectedHistorical.seasonScore.awardsBonusDetails &&
                  selectedHistorical.seasonScore.awardsBonusDetails.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-sky-500/10 px-3.5 py-2 text-[11px] text-sky-200">
                      <span className="font-bold text-sky-300">개인 수상 가산점:</span>
                      {selectedHistorical.seasonScore.awardsBonusDetails.map((d) => (
                        <span
                          key={d}
                          className="rounded bg-raised px-2 py-0.5 font-semibold"
                        >
                          {shownScoreDetail(d)}
                        </span>
                      ))}
                    </div>
                  )}
              </div>

              {/* Full Prime Squad: Formation PitchBoard + Manager / Effective OVR / Bench */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="hud-title text-xs">
                      {formatFormationShort(selectedHistorical.formation)} ·{' '}
                      {TACTICS[selectedHistorical.defaultTactic].shortName}
                    </h4>
                    {historicalPitchData && (
                      <span className="hud-chip border-emerald-400/35 bg-emerald-500/12 font-mono text-[11px] text-emerald-300">
                        실효 OVR {historicalPitchData.effectiveStarterOvr.toFixed(1)}
                      </span>
                    )}
                    <span className="hud-chip font-mono text-[11px]">
                      선발 OVR {formatDecimal1(selectedHistorical.teamAvgOvr)} · 시너지 +
                      {selectedHistorical.avgSynergyOvrBonus.toFixed(1)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                  {/* Left: Formation Pitch */}
                  <div className="lg:col-span-7 mx-auto w-full max-w-[490px]">
                    {historicalPitchData && (
                      <PitchBoard
                        formation={selectedHistorical.formation}
                        starters={selectedHistorical.starters}
                        bench={selectedHistorical.bench}
                        chemistry={historicalPitchData.chem}
                        managerTraitId={selectedHistorical.managerTraitId}
                        conditionByPlayerId={{}}
                        showBench={false}
                        showChemBreakdown={true}
                        compact={true}
                        onSlotClick={(area, idx) => {
                          const p =
                            area === 'starter'
                              ? selectedHistorical.starters[idx]
                              : selectedHistorical.bench[idx];
                          if (p) setInspectedPlayer(p);
                        }}
                        onInspectPlayer={(p) => setInspectedPlayer(p)}
                      />
                    )}
                  </div>

                  {/* Right: Manager Profile + Bench Squad */}
                  <div className="lg:col-span-5 space-y-3">
                    {/* Manager Card */}
                    <div className="rounded-lg border border-amber-400/30 bg-panel p-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-11 shrink-0 items-center justify-center rounded-md bg-raised">
                          <PixelManagerAvatar
                            avatar={selectedHistorical.managerAvatar}
                            clubPrimaryColor={
                              selectedHistorical.userClub.primaryColor
                            }
                            clubSecondaryColor={
                              selectedHistorical.userClub.secondaryColor
                            }
                            size={34}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-black text-white">
                              {selectedHistorical.managerName}
                            </span>
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-300 tabular-nums shrink-0">
                              OVR {selectedHistorical.managerRating}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className="rounded bg-raised px-1.5 py-0.5 font-bold text-emerald-300">
                              {MANAGER_TRAITS[selectedHistorical.managerTraitId]
                                ?.name}
                            </span>
                            <span className="rounded bg-raised px-1.5 py-0.5 font-mono font-bold text-sky-300 tabular-nums">
                              감독 궁합{' '}
                              {formatManagerFitCount(selectedHistorical.managerSynergyCount, selectedHistorical.managerTraitId)}
                            </span>
                            <span className="rounded bg-raised px-1.5 py-0.5 font-mono font-bold text-slate-300 tabular-nums">
                              케미 {selectedHistorical.chemistry}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bench Squad */}
                    {selectedHistorical.bench.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold text-slate-400">
                          벤치 ({selectedHistorical.bench.length})
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                          {selectedHistorical.bench.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setInspectedPlayer(p)}
                              className="flex items-center justify-between rounded-lg border border-line bg-panel px-2.5 py-1.5 text-left text-xs transition-colors duration-150 hover:border-amber-400/50 hover:bg-hover cursor-pointer touch-manipulation"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-8 shrink-0 rounded bg-raised py-0.5 text-center font-mono text-[10px] font-bold text-slate-400">
                                  {p.mainPositions[0]}
                                </span>
                                <CountryFlagSvg
                                  code={p.nationalityCode}
                                  nationality={p.nationality}
                                  size="sm"
                                />
                                <span className="truncate font-bold text-slate-200">
                                  {p.name}
                                </span>
                              </div>
                              <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300 tabular-nums shrink-0">
                                {p.ovr}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'hof' && selectedEntry && (
            <div className="space-y-4">
              {(() => {
                const entryRunId = (selectedEntry.runId ?? selectedEntry.id).trim();
                const globalRank = globalRankByRunId.get(entryRunId);
                const submitMsg = manualSubmitMsgByRunId[entryRunId];
                const isSubmitting = submittingRunId === entryRunId;
                const dailyEligibility = validateDailyRankingEligibility(selectedEntry);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => backToList(() => setSelectedEntry(null))}
                      className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
                    >
                      ← 목록으로
                    </button>
                    {isSupabaseConfigured && (
                      <div className="flex items-center gap-2">
                        {submitMsg && (
                          <span
                            className={`text-[11px] font-semibold ${
                              submitMsg.ok ? 'text-emerald-300' : 'text-slate-400'
                            }`}
                          >
                            {submitMsg.text}
                          </span>
                        )}
                        {globalRank ? (
                          <button
                            type="button"
                            onClick={() => {
                              setTab('global_top15');
                              setSelectedDateKey(weeklyBoard.todayKey);
                              setSelectedEntry(null);
                              setSelectedHistorical(null);
                              setSelectedGlobal(null);
                            }}
                            className="btn-ghost border-sky-400/40 text-sky-200 hover:bg-sky-500/10 min-h-9 px-3 py-1.5 text-xs"
                          >
                            <Globe className="h-3.5 w-3.5" />
                            <span>일일 랭킹 {globalRank}위</span>
                          </button>
                        ) : dailyEligibility.eligible ? (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => void handleManualGlobalSubmit(selectedEntry)}
                            className="btn-ghost border-sky-400/40 text-sky-200 hover:bg-sky-500/10 min-h-9 px-3 py-1.5 text-xs"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>
                              {isSubmitting ? '올리는 중' : '일일 랭킹 등록'}
                            </span>
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold ${
                              dailyEligibility.code === 'partial_pool'
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                                : 'border-line-strong bg-panel text-slate-400'
                            }`}
                            title={dailyEligibility.reason}
                          >
                            <Lock className="h-3 w-3 shrink-0" />
                            <span>
                              {dailyEligibility.code === 'club_tier'
                                ? '글로벌 랭킹은 스몰클럽 전용'
                                : dailyEligibility.code === 'partial_pool'
                                  ? '5대 리그 미포함'
                                  : dailyEligibility.code === 'story_mode'
                                    ? '스토리 모드 기록'
                                    : dailyEligibility.code === 'integrity'
                                      ? '등록할 수 없음'
                                      : '지난 기록이라 등록할 수 없음'}
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-panel p-4 sm:p-5">
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                  <JerseySvg
                    primaryColor={selectedEntry.userClub.primaryColor}
                    secondaryColor={selectedEntry.userClub.secondaryColor}
                    pattern={selectedEntry.userClub.pattern}
                    size={54}
                  />
                  {selectedEntry.managerAvatar && (
                    <div className="hidden sm:flex h-16 w-14 shrink-0 items-center justify-center rounded-md bg-raised">
                      <PixelManagerAvatar
                        avatar={selectedEntry.managerAvatar}
                        clubPrimaryColor={selectedEntry.userClub.primaryColor}
                        clubSecondaryColor={selectedEntry.userClub.secondaryColor}
                        size={42}
                      />
                    </div>
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-black text-white">
                        {selectedEntry.userClub.name}
                      </h3>
                      <ClubTierBadge tier={selectedEntry.clubTier} />
                      {selectedEntry.managerName && (
                        <span className="hud-chip text-xs text-emerald-300">
                          {formatManagerTitle(selectedEntry.managerName)}
                        </span>
                      )}
                      <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-xs font-black text-amber-300">
                        {selectedEntry.seasonScore.grade} ({selectedEntry.seasonScore.totalScore.toLocaleString()}점)
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      {selectedEntry.leagueKoreanName} {selectedEntry.finalLeagueRank}위 ({selectedEntry.leagueRecord} · {selectedEntry.leaguePoints}점) · {selectedEntry.cupName} {selectedEntry.cupResultLabel} · UCL {selectedEntry.uclResultLabel}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatShortDate(selectedEntry.completedAt)}
                      </span>
                      <span>포메이션 {formatFormationShort(selectedEntry.formation)}</span>
                      <span>전술 {TACTICS[selectedEntry.defaultTactic].shortName}</span>
                      <span>선발 OVR {formatDecimal1(selectedEntry.teamAvgOvr)}</span>
                      <span>케미 {selectedEntry.chemistry}</span>
                    </p>
                  </div>
                </div>

                {selectedEntry.ballonDorWinnerName && (
                  <div className="flex items-center gap-2.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3.5 py-2">
                    <PixelTrophySvg variant="ballon_dor" size={32} />
                    <div className="text-xs">
                      <div className="text-[10px] font-bold text-amber-300">
                        시즌 발롱도르
                      </div>
                      <div className="font-bold text-white">
                        {selectedEntry.ballonDorWinnerName}
                        {selectedEntry.ballonDorIsUser && (
                          <span className="ml-1 rounded bg-emerald-400 px-1 text-[10px] font-black text-slate-950">
                            내 팀
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {selectedEntry.ballonDorWinnerClub}
                        {selectedEntry.worldBestXiUserCount !== undefined &&
                          ` · 월드 베스트 11 ${selectedEntry.worldBestXiUserCount}명`}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Score Breakdown (including Squad Craft & Individual Awards Bonus) */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
                {[
                  { label: '리그 환산 승점', val: selectedEntry.seasonScore.leagueConvertedScore },
                  {
                    label:
                      typeof selectedEntry.seasonScore.leagueDifficultyFactor === 'number'
                        ? `리그 순위 (×${selectedEntry.seasonScore.leagueDifficultyFactor.toFixed(2)})`
                        : '리그 순위',
                    val: selectedEntry.seasonScore.leagueRankBonus,
                    sub:
                      typeof selectedEntry.seasonScore.leagueStrengthAvg === 'number'
                        ? `리그 평균 ${selectedEntry.seasonScore.leagueStrengthAvg.toFixed(1)}`
                        : undefined,
                  },
                  { label: '자국 컵', val: selectedEntry.seasonScore.cupBonus },
                  { label: '챔피언스리그', val: selectedEntry.seasonScore.uclBonus },
                  { label: '우승·대기록', val: selectedEntry.seasonScore.honorsBonus },
                  { label: '스쿼드·감독 궁합', val: selectedEntry.seasonScore.squadCraftBonus ?? 0 },
                  { label: '언더독 보너스', val: selectedEntry.seasonScore.underdogBonus },
                  { label: '개인 수상', val: selectedEntry.seasonScore.awardsBonus ?? 0 },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-line bg-canvas p-2.5 text-center"
                  >
                    <div className="text-[10px] text-slate-400">{item.label}</div>
                    <div className="mt-1 font-mono text-sm font-black text-emerald-300">
                      +{item.val.toLocaleString()}
                    </div>
                    {item.sub && (
                      <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                        {item.sub}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {selectedEntry.seasonScore.ffpPenaltyPoints !== undefined &&
                selectedEntry.seasonScore.ffpPenaltyPoints > 0 && (() => {
                  const tier = resolveFfpPenaltyTier(
                    selectedEntry.seasonScore.ffpPenaltyPct,
                    selectedEntry.seasonScore.ffpTier,
                  );
                  const isTier1 = tier === 1;
                  return (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-[11px] tabular-nums ${
                        isTier1
                          ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      <span className={`font-bold ${isTier1 ? 'text-amber-300' : 'text-rose-300'}`}>
                        {formatFfpScorePenaltyLabel(
                          selectedEntry.seasonScore.ffpPenaltyPct,
                          selectedEntry.seasonScore.ffpTier,
                        )}
                      </span>
                      <span className={`font-mono font-black ${isTier1 ? 'text-amber-300' : 'text-rose-300'}`}>
                        -{selectedEntry.seasonScore.ffpPenaltyPoints.toLocaleString()}점
                      </span>
                    </div>
                  );
                })()}

              {selectedEntry.seasonScore.honorsBonusDetails &&
                selectedEntry.seasonScore.honorsBonusDetails.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
                    <span className="font-bold text-amber-300">우승·대기록 가산점:</span>
                    {selectedEntry.seasonScore.honorsBonusDetails.map((d) => (
                      <span
                        key={d}
                        className="rounded bg-raised px-2 py-0.5 font-semibold"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                )}

              {selectedEntry.seasonScore.squadCraftDetails &&
                selectedEntry.seasonScore.squadCraftDetails.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-emerald-500/10 px-3.5 py-2 text-[11px] text-emerald-200">
                    <span className="font-bold text-emerald-300 whitespace-nowrap">전력·케미·감독 궁합:</span>
                    {selectedEntry.seasonScore.squadCraftDetails.map((d) => (
                      <span
                        key={d}
                        className="rounded bg-raised px-2 py-0.5 font-semibold"
                      >
                        {shownScoreDetail(d)}
                      </span>
                    ))}
                  </div>
                )}

              {selectedEntry.seasonScore.awardsBonusDetails &&
                selectedEntry.seasonScore.awardsBonusDetails.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-sky-500/10 px-3.5 py-2 text-[11px] text-sky-200">
                    <span className="font-bold text-sky-300">개인 수상 가산점:</span>
                    {selectedEntry.seasonScore.awardsBonusDetails.map((d) => (
                      <span
                        key={d}
                        className="rounded bg-raised px-2 py-0.5 font-semibold"
                      >
                        {shownScoreDetail(d)}
                      </span>
                    ))}
                  </div>
                )}

              {/* Compact 1~2 Line Team Intro */}
              <TeamIntroBanner
                intro={resolveHofTeamStory(selectedEntry).intro}
                compact
              />

              {/* Detail Sub-Tabs: Squad vs Team Story vs Full Match History */}
              <div className="flex items-center gap-4 overflow-x-auto border-b border-line">
                <button
                  type="button"
                  onClick={() => setDetailSubTab('squad')}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    detailSubTab === 'squad'
                      ? 'border-emerald-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  스쿼드
                </button>
                <button
                  type="button"
                  onClick={() => setDetailSubTab('story')}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    detailSubTab === 'story'
                      ? 'border-amber-400 text-amber-200'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  팀 스토리
                </button>
                <button
                  type="button"
                  onClick={() => setDetailSubTab('history')}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    detailSubTab === 'history'
                      ? 'border-emerald-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  경기 기록 ({selectedEntry.matchHistory?.length ?? 0})
                </button>
              </div>

              {detailSubTab === 'story' ? (
                <TeamStoryTab
                  story={resolveHofTeamStory(selectedEntry)}
                  clubName={selectedEntry.userClub.name}
                  showIntroBanner={false}
                />
              ) : detailSubTab === 'squad' ? (
                userEntryPitchData ? (
                  <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="hud-title text-xs">
                          {formatFormationShort(selectedEntry.formation)} ·{' '}
                          {TACTICS[selectedEntry.defaultTactic].shortName}
                        </h4>
                        <span className="hud-chip border-emerald-400/35 bg-emerald-500/12 font-mono text-[11px] text-emerald-300">
                          실효 OVR{' '}
                          {userEntryPitchData.effectiveStarterOvr.toFixed(1)}
                        </span>
                        <span className="hud-chip font-mono text-[11px]">
                          선발 OVR {formatDecimal1(selectedEntry.teamAvgOvr)} · 시너지 +
                          {userEntryPitchData.avgSynBonus.toFixed(1)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                      {/* Left: Formation Pitch */}
                      <div className="lg:col-span-7 mx-auto w-full max-w-[490px]">
                        <PitchBoard
                          formation={selectedEntry.formation}
                          starters={userEntryPitchData.starters}
                          bench={userEntryPitchData.bench}
                          chemistry={userEntryPitchData.chem}
                          managerTraitId={selectedEntry.managerTraitId}
                          conditionByPlayerId={{}}
                          showBench={false}
                          showChemBreakdown={true}
                          compact={true}
                          onSlotClick={(area, idx) => {
                            const p =
                              area === 'starter'
                                ? userEntryPitchData.starters[idx]
                                : userEntryPitchData.bench[idx];
                            if (p) setInspectedPlayer(p);
                          }}
                          onInspectPlayer={(p) => setInspectedPlayer(p)}
                        />
                      </div>

                      {/* Right: Manager Profile + Bench Squad */}
                      <div className="lg:col-span-5 space-y-3">
                        <div className="rounded-lg border border-emerald-400/25 bg-panel p-3">
                          <div className="flex items-center gap-3">
                            {selectedEntry.managerAvatar && (
                              <div className="flex h-12 w-11 shrink-0 items-center justify-center rounded-md bg-raised">
                                <PixelManagerAvatar
                                  avatar={selectedEntry.managerAvatar}
                                  clubPrimaryColor={
                                    selectedEntry.userClub.primaryColor
                                  }
                                  clubSecondaryColor={
                                    selectedEntry.userClub.secondaryColor
                                  }
                                  size={34}
                                />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-black text-white">
                                  {selectedEntry.managerName ?? '감독'}
                                </span>
                                {typeof selectedEntry.managerRating ===
                                  'number' && (
                                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-300 tabular-nums shrink-0">
                                    OVR {selectedEntry.managerRating}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                                {selectedEntry.managerTraitId && (
                                  <span className="rounded bg-raised px-1.5 py-0.5 font-bold text-emerald-300">
                                    {
                                      MANAGER_TRAITS[
                                        selectedEntry.managerTraitId
                                      ]?.name
                                    }
                                  </span>
                                )}
                                <span className="rounded bg-raised px-1.5 py-0.5 font-mono font-bold text-slate-300 tabular-nums">
                                  케미 {userEntryPitchData.chem.total}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {userEntryPitchData.bench.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-bold text-slate-400">
                              벤치 ({userEntryPitchData.bench.length})
                            </div>
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                              {userEntryPitchData.bench.map((p) => {
                                const st = userEntryPitchData.statsById.get(
                                  p.id,
                                );
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setInspectedPlayer(p)}
                                    className="flex items-center justify-between rounded-lg border border-line bg-panel px-2.5 py-1.5 text-left text-xs transition-colors duration-150 hover:border-emerald-400/50 hover:bg-hover cursor-pointer touch-manipulation"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="w-8 shrink-0 rounded bg-raised py-0.5 text-center font-mono text-[10px] font-bold text-slate-400">
                                        {p.mainPositions[0]}
                                      </span>
                                      <CountryFlagSvg
                                        code={p.nationalityCode}
                                        nationality={p.nationality}
                                        size="sm"
                                      />
                                      <span className="truncate font-bold text-slate-200">
                                        {p.name}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {st && (st.goals > 0 || st.assists > 0) && (
                                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                          {st.goals}골 {st.assists}도움
                                        </span>
                                      )}
                                      <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300 tabular-nums">
                                        {p.ovr}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="empty-state">
                    예전 버전 기록이라 포메이션이 남아 있지 않습니다.
                  </div>
                )
              ) : (
                <div className="rounded-lg border border-line bg-canvas p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['all', '전체'],
                          ['league', '리그'],
                          ['cup', '자국 컵'],
                          ['ucl', '챔피언스리그'],
                        ] as [HofHistoryFilter, string][]
                      ).map(([fid, flabel]) => (
                        <button
                          key={fid}
                          type="button"
                          onClick={() => setHistoryFilter(fid)}
                          className={`min-h-9 rounded-md border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                            historyFilter === fid
                              ? 'border-sky-400/50 bg-hover text-white'
                              : 'border-line text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {flabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  {!selectedEntry.matchHistory || selectedEntry.matchHistory.length === 0 ? (
                    <p className="empty-state">
                      예전 버전에서 저장한 시즌이라 경기별 기록이 없습니다.
                    </p>
                  ) : (
                    <div className="max-h-80 space-y-1.5 overflow-y-auto overscroll-contain touch-pan-y pr-1">
                      {selectedEntry.matchHistory
                        .filter(
                          (m) =>
                            historyFilter === 'all' ||
                            m.competition === historyFilter,
                        )
                        .map((m, idx) => (
                          <div
                            key={`${m.label}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  m.competition === 'ucl'
                                    ? 'bg-sky-500/20 text-sky-300'
                                    : m.competition === 'cup'
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-raised text-slate-300'
                                }`}
                              >
                                {currentStageLabel(m.label)}
                              </span>
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-black ${
                                  m.outcome === 'W'
                                    ? 'bg-emerald-500 text-slate-950'
                                    : m.outcome === 'L'
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-slate-600 text-white'
                                }`}
                              >
                                {m.outcome === 'W' ? '승' : m.outcome === 'L' ? '패' : '무'}
                              </span>
                              <span className="min-w-0 break-keep font-semibold text-white">
                                {historyVenueLabel(m)} · {m.opponentName}
                              </span>
                              {m.scorers.length > 0 && (
                                <span className="hidden sm:inline truncate text-[11px] text-slate-400">
                                  득점 {groupScorerEntries(m.scorers).join(', ')}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 font-mono font-bold text-white shrink-0">
                              <span>
                                {m.userGoals} - {m.oppGoals}
                              </span>
                              {m.note && (
                                <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] text-purple-200">
                                  {m.note}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'global_top15' && !selectedGlobal && (
            <div className="space-y-4">
              {/* Who gets on the board, and when it is cleared */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-400 break-keep">
                <span>스몰클럽으로 5대 리그를 모두 고른 시즌 1 기록만 오릅니다.</span>
                <span className="text-slate-500 tabular-nums">
                  {isAllTimeView
                    ? '초기화 없음'
                    : `${weeklyBoard.weekStartKey.slice(5).replace('-', '.')} (월) ~ ${weeklyBoard.weekEndKey.slice(5).replace('-', '.')} (일) · 월요일 0시 초기화`}
                </span>
              </div>

              {/* All-Time TOP 30 + Weekly TOP 10 + Daily Date Tabs */}
              <div
                ref={rankingTabsRef}
                role="tablist"
                aria-label="역대, 주간, 일일 랭킹 선택"
                className="flex items-center gap-4 overflow-x-auto border-b border-line max-sm:[mask-image:linear-gradient(to_right,#000_85%,transparent)] max-sm:pr-6"
              >
                <button
                  id="legacy-ranking-tab-all-time"
                  type="button"
                  role="tab"
                  aria-selected={isAllTimeView}
                  onClick={() => setSelectedDateKey('all_time')}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    isAllTimeView
                      ? 'border-amber-400 text-amber-200'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Award className={`h-3.5 w-3.5 shrink-0 ${isAllTimeView ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span>역대 TOP {GLOBAL_ALL_TIME_TOP_LIMIT}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                      isAllTimeView
                        ? 'bg-amber-400/25 text-amber-100'
                        : 'bg-raised text-slate-400'
                    }`}
                  >
                    {allTimeEntries.length}/{GLOBAL_ALL_TIME_TOP_LIMIT}
                  </span>
                </button>

                <button
                  id="legacy-ranking-tab-weekly"
                  type="button"
                  role="tab"
                  aria-selected={isWeeklyView}
                  onClick={() => setSelectedDateKey('weekly')}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    isWeeklyView
                      ? 'border-sky-400 text-sky-200'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Trophy className={`h-3.5 w-3.5 shrink-0 ${isWeeklyView ? 'text-sky-400' : 'text-slate-500'}`} />
                  <span>주간 TOP {GLOBAL_WEEKLY_TOP_LIMIT}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                      isWeeklyView
                        ? 'bg-sky-400/25 text-sky-100'
                        : 'bg-raised text-slate-400'
                    }`}
                  >
                    {weeklyBoard.weeklyEntries.length}/{GLOBAL_WEEKLY_TOP_LIMIT}
                  </span>
                </button>

                <span
                  className="h-4 w-px shrink-0 bg-line-strong"
                  aria-hidden="true"
                />

                {weeklyBoard.buckets.map((bucket) => {
                  const isActive =
                    !isAllTimeView &&
                    !isWeeklyView &&
                    (activeDailyBucket?.dateKey ?? weeklyBoard.todayKey) ===
                      bucket.dateKey;
                  const count = bucket.entries.length;
                  return (
                    <button
                      key={bucket.dateKey}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedDateKey(bucket.dateKey)}
                      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        isActive
                          ? bucket.isToday ? 'border-sky-400 text-sky-200' : 'border-emerald-400 text-emerald-200'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span>{bucket.label}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                          isActive
                            ? bucket.isToday ? 'bg-sky-400/20 text-sky-200' : 'bg-emerald-400/20 text-emerald-200'
                            : 'bg-raised text-slate-500'
                        }`}
                      >
                        {bucket.isToday
                          ? `${count}/${bucket.limit}`
                          : `TOP ${bucket.limit}${count > 0 ? ` · ${count}` : ''}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Top Bar: Active Board Status + Cutoff + Refresh */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-line bg-canvas px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300 tabular-nums">
                  <span>
                    {globalEntries.length} / {activeDailyLimit}팀
                  </span>
                  {(isAllTimeView || isWeeklyView || activeDailyBucket?.isToday) &&
                    globalEntries.length >= activeDailyLimit &&
                    globalCutoff !== null && (
                      <span className="font-bold text-amber-300">
                        {activeDailyLimit}위 {globalCutoff.toLocaleString()}점
                      </span>
                    )}
                </div>
                {isSupabaseConfigured && (
                  <button
                    type="button"
                    disabled={globalLoading}
                    onClick={() => void loadGlobalRankings()}
                    className="btn-ghost hover:border-sky-400/50 min-h-9 px-2.5 py-1 text-[11px]"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${globalLoading ? 'animate-spin' : ''}`}
                    />
                    <span>새로고침</span>
                  </button>
                )}
              </div>

              {/* Missing Challenger Squad Notice */}
              {challengeNotice && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-amber-400/40 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs font-semibold text-amber-200 break-keep">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
                    <span>{challengeNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChallengeNotice(null)}
                    className="modal-close"
                    aria-label="안내 닫기"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {!isSupabaseConfigured ? (
                <div className="empty-state py-10">
                  <Globe className="mb-1 h-8 w-8 text-slate-600" />
                  <p className="text-sm font-bold text-slate-300">
                    랭킹 서버에 연결되어 있지 않습니다.
                  </p>
                  <p className="text-xs text-slate-500">
                    내 명예의 전당과 싱글플레이는 그대로 쓸 수 있습니다.
                  </p>
                </div>
              ) : globalLoading && globalEntries.length === 0 ? (
                <RankingListSkeleton rows={5} />
              ) : globalError && globalEntries.length === 0 ? (
                <div className="empty-state gap-2 border-rose-500/35 py-8">
                  <p className="text-sm font-bold text-rose-200 break-keep">{globalError}</p>
                  <button
                    type="button"
                    onClick={() => void loadGlobalRankings()}
                    className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>다시 시도</span>
                  </button>
                </div>
              ) : globalEntries.length === 0 ? (
                <div className="empty-state py-10">
                  <Trophy className="mb-1 h-8 w-8 text-slate-600" />
                  <p className="text-sm font-bold text-slate-300">
                    {isAllTimeView || isWeeklyView || activeDailyBucket?.isToday
                      ? '아직 오른 팀이 없습니다.'
                      : `${activeDailyBucket?.label ?? selectedDateKey}에 오른 팀이 없습니다.`}
                  </p>
                  <p className="text-xs text-slate-500 break-keep">
                    {isAllTimeView
                      ? '스몰클럽으로 5대 리그를 모두 고르고 시즌 1을 마치면 도전할 수 있습니다.'
                      : isWeeklyView
                        ? '스몰클럽으로 5대 리그를 모두 고르고 이번 주 안에 시즌 1을 마치면 도전할 수 있습니다.'
                        : activeDailyBucket?.isToday
                          ? '스몰클럽으로 5대 리그를 모두 고르고 오늘 시즌 1을 마치면 첫 자리를 차지할 수 있습니다.'
                          : `지난 날짜는 상위 ${GLOBAL_PAST_DAY_ARCHIVE_LIMIT}팀만 남깁니다. 이번 주 월요일부터 쌓입니다.`}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {globalError && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-500/35 bg-rose-500/[0.07] px-3 py-2 text-xs text-rose-200">
                      <span>{globalError}</span>
                      <button
                        type="button"
                        onClick={() => void loadGlobalRankings()}
                        className="btn-ghost border-rose-400/40 text-rose-100 hover:bg-rose-500/15 min-h-9 px-2 py-0.5 text-[11px]"
                      >
                        다시 시도
                      </button>
                    </div>
                  )}
                  {globalEntries.map((entry) => {
                    const isMine = localRunIds.has(entry.runId);
                    const dreamRec =
                      legacyState.dreamMatchRecords?.[`global:${entry.runId}`];
                    const trait = entry.managerTraitId
                      ? MANAGER_TRAITS[entry.managerTraitId]
                      : null;
                    const rankBorderClass =
                      entry.rank === 1
                        ? 'border-amber-400/50 bg-amber-500/[0.05]'
                        : entry.rank === 2
                          ? 'border-slate-400/40 bg-panel'
                          : entry.rank === 3
                            ? 'border-amber-600/40 bg-panel'
                            : isMine
                              ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                              : 'border-line bg-panel hover:border-line-strong';

                    return (
                      <div
                        key={entry.id}
                        className={`rounded-lg border p-3.5 sm:p-4 transition-colors duration-150 ${rankBorderClass}`}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          {/* Left: Rank + Jersey + Avatar + Team Meta */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              setGlobalDetailSubTab('squad');
                              setSelectedGlobal(entry);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setGlobalDetailSubTab('squad');
                                setSelectedGlobal(entry);
                              }
                            }}
                            className="flex items-start sm:items-center gap-3 min-w-0 flex-1 cursor-pointer text-left"
                          >
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-display text-sm font-black tabular-nums ${getMedalBadgeClass(entry.rank)}`}
                            >
                              {entry.rank}
                            </div>

                            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-raised">
                              <JerseySvg
                                primaryColor={entry.clubProfile.primaryColor}
                                secondaryColor={entry.clubProfile.secondaryColor}
                                pattern={entry.clubProfile.pattern}
                                label={entry.clubProfile.shortName}
                                size={32}
                              />
                            </div>

                            <div className="hidden sm:flex h-11 w-9 shrink-0 items-center justify-center rounded-md bg-raised">
                              <PixelManagerAvatar
                                avatar={entry.managerAvatar}
                                clubPrimaryColor={entry.clubProfile.primaryColor}
                                clubSecondaryColor={
                                  entry.clubProfile.secondaryColor
                                }
                                size={28}
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h3 className="min-w-0 break-keep text-sm font-black text-white">
                                  {entry.clubProfile.name}
                                </h3>
                                <span className="min-w-0 break-keep text-[11px] font-semibold text-slate-300">
                                  {entry.managerName}
                                </span>
                                {!isTierRankingEligible(entry.squadSnapshot.clubTier) && (
                                  <PreviousRuleBadge />
                                )}
                                {isMine && (
                                  <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                                    내 팀
                                  </span>
                                )}
                                {entry.isTreble && (
                                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                                    트레블
                                  </span>
                                )}
                                {dreamRec && dreamRec.wins > 0 && (
                                  <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                                    내 전적 {dreamRec.wins}승 {dreamRec.losses}패
                                  </span>
                                )}
                              </div>

                              <p className="mt-1 text-[11px] text-slate-400 break-keep tabular-nums">
                                {[
                                  formatFormationShort(entry.formation),
                                  TACTICS[entry.defaultTactic].shortName,
                                  `선발 OVR ${formatDecimal1(entry.teamAvgOvr)}`,
                                  `케미 ${entry.chemistry}`,
                                  trait?.name,
                                  isWeeklyView && entry.rankingDate
                                    ? formatKstDateTabLabel(entry.rankingDate, weeklyBoard.todayKey)
                                    : formatShortDate(entry.achievedAt),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>

                              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                {entry.trophies.slice(0, 3).map((tr) => (
                                  <span
                                    key={tr}
                                    className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                                  >
                                    {tr}
                                  </span>
                                ))}
                                {entry.topScorerSummary &&
                                  entry.topScorerSummary !== '-' && (
                                    <span className="rounded bg-panel border border-line px-1.5 py-0.5 text-[10px] text-slate-300 truncate max-w-[180px]">
                                      {tidyScorerSummary(entry.topScorerSummary)}
                                    </span>
                                  )}
                              </div>
                            </div>
                          </div>

                          {/* Right: Score + Actions */}
                          <div className="flex items-center justify-between sm:justify-end gap-3 border-t border-line pt-2.5 sm:border-t-0 sm:pt-0 shrink-0">
                            <div className="text-left sm:text-right">
                              <div className="text-[11px] font-bold text-amber-400">
                                {entry.grade} 등급
                              </div>
                              <div className="font-display text-lg font-black text-white tabular-nums leading-tight">
                                {entry.seasonScore.toLocaleString()}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setGlobalDetailSubTab('squad');
                                  setSelectedGlobal(entry);
                                }}
                                className="btn-ghost min-h-9 px-2.5 py-1 text-xs"
                              >
                                스쿼드
                              </button>
                              <button
                                type="button"
                                onClick={() => handleChallengeGlobalTeam(entry)}
                                className="btn-ghost min-h-9 border-amber-400/40 px-2.5 py-1 text-xs text-amber-200"
                              >
                                <Swords className="h-3.5 w-3.5" />
                                <span>1대1 대전</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* GLOBAL RANKING TEAM DETAIL VIEW */}
          {tab === 'global_top15' && selectedGlobal && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGlobal(null);
                    setGlobalDetailSubTab('squad');
                    setChallengeNotice(null);
                  }}
                  className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
                >
                  {selectedGlobal.boardSource === 'all_time'
                    ? `← 역대 TOP ${josa(GLOBAL_ALL_TIME_TOP_LIMIT, '으로/로')} 돌아가기`
                    : selectedGlobal.boardSource === 'weekly'
                      ? `← 주간 TOP ${josa(GLOBAL_WEEKLY_TOP_LIMIT, '으로/로')} 돌아가기`
                      : '← 일일 랭킹으로 돌아가기'}
                </button>
                <button
                  type="button"
                  onClick={() => handleChallengeGlobalTeam(selectedGlobal)}
                  className="btn-primary min-h-9 px-4 py-2 text-xs"
                >
                  <Swords className="h-4 w-4" />
                  <span>이 팀과 1대1 대전</span>
                </button>
              </div>

              {challengeNotice && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-amber-400/40 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs font-semibold text-amber-200 break-keep">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
                    <span>{challengeNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChallengeNotice(null)}
                    className="modal-close"
                    aria-label="안내 닫기"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Hero Card */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-sky-400/35 bg-panel p-4 sm:p-5">
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg font-display text-lg font-black tabular-nums ${getMedalBadgeClass(selectedGlobal.rank)}`}
                  >
                    {selectedGlobal.rank}
                  </div>
                  <JerseySvg
                    primaryColor={selectedGlobal.clubProfile.primaryColor}
                    secondaryColor={selectedGlobal.clubProfile.secondaryColor}
                    pattern={selectedGlobal.clubProfile.pattern}
                    label={selectedGlobal.clubProfile.shortName}
                    size={50}
                  />
                  <div className="hidden sm:flex h-15 w-13 shrink-0 items-center justify-center rounded-md bg-raised">
                    <PixelManagerAvatar
                      avatar={selectedGlobal.managerAvatar}
                      clubPrimaryColor={selectedGlobal.clubProfile.primaryColor}
                      clubSecondaryColor={
                        selectedGlobal.clubProfile.secondaryColor
                      }
                      size={40}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg sm:text-xl font-black text-white truncate">
                        {selectedGlobal.clubProfile.name}
                      </h3>
                      {!isTierRankingEligible(selectedGlobal.squadSnapshot.clubTier) && (
                        <PreviousRuleBadge />
                      )}
                      <span className="hud-chip text-xs text-sky-300">
                        {formatManagerTitle(selectedGlobal.managerName)}
                      </span>
                      <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-xs font-black text-amber-300 tabular-nums">
                        {selectedGlobal.grade} (
                        {selectedGlobal.seasonScore.toLocaleString()}점)
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      {selectedGlobal.leagueKoreanName}{' '}
                      {selectedGlobal.finalLeagueRank}위 (
                      {selectedGlobal.leagueRecord} ·{' '}
                      {selectedGlobal.leaguePoints}점) ·{' '}
                      {selectedGlobal.cupName} {selectedGlobal.cupResultLabel} ·
                      UCL {selectedGlobal.uclResultLabel}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {selectedGlobal.rankingDate ??
                          formatShortDate(selectedGlobal.achievedAt)}
                      </span>
                      <span>포메이션 {formatFormationShort(selectedGlobal.formation)}</span>
                      <span>
                        전술 {TACTICS[selectedGlobal.defaultTactic].shortName}
                      </span>
                      <span>선발 OVR {formatDecimal1(selectedGlobal.teamAvgOvr)}</span>
                      <span>케미 {selectedGlobal.chemistry}</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Trophies */}
              {(selectedGlobal.isTreble || selectedGlobal.trophies.length > 0) && (
                <div className="flex flex-wrap gap-2">
                  {selectedGlobal.isTreble && (
                    <span className="rounded-md border border-amber-400/60 bg-amber-500/15 px-2.5 py-0.5 text-xs font-extrabold text-amber-100 whitespace-nowrap">
                      트레블
                    </span>
                  )}
                  {selectedGlobal.trophies.map((tr) => (
                    <span
                      key={tr}
                      className="rounded-md border border-amber-400/30 bg-amber-500/[0.07] px-2.5 py-0.5 text-xs font-bold text-amber-200"
                    >
                      {tr}
                    </span>
                  ))}
                </div>
              )}

              {/* 8-Column Score Breakdown */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                {[
                  {
                    label: '리그 환산 승점',
                    val: selectedGlobal.scoreBreakdown.leagueConvertedScore,
                  },
                  {
                    label:
                      typeof selectedGlobal.scoreBreakdown.leagueDifficultyFactor === 'number'
                        ? `리그 순위 (×${selectedGlobal.scoreBreakdown.leagueDifficultyFactor.toFixed(2)})`
                        : '리그 순위',
                    val: selectedGlobal.scoreBreakdown.leagueRankBonus,
                    sub:
                      typeof selectedGlobal.scoreBreakdown.leagueStrengthAvg === 'number'
                        ? `리그 평균 ${selectedGlobal.scoreBreakdown.leagueStrengthAvg.toFixed(1)}`
                        : undefined,
                  },
                  {
                    label: '자국 컵',
                    val: selectedGlobal.scoreBreakdown.cupBonus,
                  },
                  {
                    label: '챔피언스리그',
                    val: selectedGlobal.scoreBreakdown.uclBonus,
                  },
                  {
                    label: '우승·대기록',
                    val: selectedGlobal.scoreBreakdown.honorsBonus,
                  },
                  {
                    label: '스쿼드·감독 궁합',
                    val: selectedGlobal.scoreBreakdown.squadCraftBonus ?? 0,
                  },
                  {
                    label: '언더독 보너스',
                    val: selectedGlobal.scoreBreakdown.underdogBonus,
                  },
                  {
                    label: '개인 수상',
                    val: selectedGlobal.scoreBreakdown.awardsBonus ?? 0,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-line bg-canvas p-2.5 text-center"
                  >
                    <div className="text-[10px] text-slate-400">
                      {item.label}
                    </div>
                    <div className="mt-1 font-mono text-sm font-black text-sky-300 tabular-nums">
                      +{item.val.toLocaleString()}
                    </div>
                    {item.sub && (
                      <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                        {item.sub}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {selectedGlobal.scoreBreakdown.ffpPenaltyPoints !== undefined &&
                selectedGlobal.scoreBreakdown.ffpPenaltyPoints > 0 && (() => {
                  const tier = resolveFfpPenaltyTier(
                    selectedGlobal.scoreBreakdown.ffpPenaltyPct,
                    selectedGlobal.scoreBreakdown.ffpTier,
                  );
                  const isTier1 = tier === 1;
                  return (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-[11px] tabular-nums ${
                        isTier1
                          ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      <span className={`font-bold ${isTier1 ? 'text-amber-300' : 'text-rose-300'}`}>
                        {formatFfpScorePenaltyLabel(
                          selectedGlobal.scoreBreakdown.ffpPenaltyPct,
                          selectedGlobal.scoreBreakdown.ffpTier,
                        )}
                      </span>
                      <span className={`font-mono font-black ${isTier1 ? 'text-amber-300' : 'text-rose-300'}`}>
                        -{selectedGlobal.scoreBreakdown.ffpPenaltyPoints.toLocaleString()}점
                      </span>
                    </div>
                  );
                })()}

              {/* Compact 1~2 Line Team Intro */}
              <TeamIntroBanner
                intro={resolveGlobalEntryTeamStory(selectedGlobal).intro}
                compact
              />

              {/* Sub-Tab Switcher: Squad vs Team Story */}
              <div className="flex items-center gap-4 overflow-x-auto border-b border-line">
                <button
                  type="button"
                  onClick={() => setGlobalDetailSubTab('squad')}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    globalDetailSubTab === 'squad'
                      ? 'border-sky-400 text-sky-200'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>스쿼드</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGlobalDetailSubTab('story')}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    globalDetailSubTab === 'story'
                      ? 'border-amber-400 text-amber-200'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>팀 스토리</span>
                </button>
              </div>

              {globalDetailSubTab === 'story' && (
                <TeamStoryTab
                  story={resolveGlobalEntryTeamStory(selectedGlobal)}
                  clubName={selectedGlobal.clubProfile.name}
                  showIntroBanner={false}
                />
              )}

              {/* Formation PitchBoard + Manager & Bench */}
              {globalDetailSubTab === 'squad' && globalPitchData && (
                <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="hud-title text-xs">
                        {formatFormationShort(selectedGlobal.formation)} ·{' '}
                        {TACTICS[selectedGlobal.defaultTactic].shortName}
                      </h4>
                      <span className="hud-chip border-emerald-400/35 bg-emerald-500/12 font-mono text-[11px] text-emerald-300">
                        실효 OVR{' '}
                        {globalPitchData.effectiveStarterOvr.toFixed(1)}
                      </span>
                      <span className="hud-chip font-mono text-[11px]">
                        선발 OVR {formatDecimal1(selectedGlobal.teamAvgOvr)} · 시너지 +
                        {globalPitchData.avgSynBonus.toFixed(1)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                    <div className="lg:col-span-7 mx-auto w-full max-w-[490px]">
                      <PitchBoard
                        formation={selectedGlobal.formation}
                        starters={globalPitchData.starters}
                        bench={globalPitchData.bench}
                        chemistry={globalPitchData.chem}
                        managerTraitId={selectedGlobal.managerTraitId}
                        conditionByPlayerId={{}}
                        showBench={false}
                        showChemBreakdown={true}
                        compact={true}
                        onSlotClick={(area, idx) => {
                          const p =
                            area === 'starter'
                              ? globalPitchData.starters[idx]
                              : globalPitchData.bench[idx];
                          if (p) setInspectedPlayer(p);
                        }}
                        onInspectPlayer={(p) => setInspectedPlayer(p)}
                      />
                    </div>

                    <div className="lg:col-span-5 space-y-3">
                      <div className="rounded-lg border border-sky-400/25 bg-panel p-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-11 shrink-0 items-center justify-center rounded-md bg-raised">
                            <PixelManagerAvatar
                              avatar={selectedGlobal.managerAvatar}
                              clubPrimaryColor={
                                selectedGlobal.clubProfile.primaryColor
                              }
                              clubSecondaryColor={
                                selectedGlobal.clubProfile.secondaryColor
                              }
                              size={34}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-black text-white">
                                {selectedGlobal.managerName}
                              </span>
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-300 tabular-nums shrink-0">
                                OVR {selectedGlobal.managerRating}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                              {selectedGlobal.managerTraitId && (
                                <span className="rounded bg-raised px-1.5 py-0.5 font-bold text-emerald-300">
                                  {
                                    MANAGER_TRAITS[
                                      selectedGlobal.managerTraitId
                                    ]?.name
                                  }
                                </span>
                              )}
                              <span className="rounded bg-raised px-1.5 py-0.5 font-mono font-bold text-slate-300 tabular-nums">
                                케미 {globalPitchData.chem.total}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {globalPitchData.bench.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold text-slate-400">
                            벤치 ({globalPitchData.bench.length})
                          </div>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                            {globalPitchData.bench.map((p) => {
                              const st = globalPitchData.statsById.get(p.id);
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => setInspectedPlayer(p)}
                                  className="flex items-center justify-between rounded-lg border border-line bg-panel px-2.5 py-1.5 text-left text-xs transition-colors duration-150 hover:border-sky-400/50 hover:bg-hover cursor-pointer touch-manipulation"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-8 shrink-0 rounded bg-raised py-0.5 text-center font-mono text-[10px] font-bold text-slate-400">
                                      {p.mainPositions[0]}
                                    </span>
                                    <CountryFlagSvg
                                      code={p.nationalityCode}
                                      nationality={p.nationality}
                                      size="sm"
                                    />
                                    <span className="truncate font-bold text-slate-200">
                                      {p.name}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {st &&
                                      ((st.goals ?? 0) > 0 ||
                                        (st.assists ?? 0) > 0) && (
                                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                          {st.goals ?? 0}골 {st.assists ?? 0}도움
                                        </span>
                                      )}
                                    <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300 tabular-nums">
                                      {p.ovr}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'achievements' && (
            <div className="space-y-4">
              {/* Progress Bar & Filters */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel p-4">
                <div className="min-w-[200px] flex-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="hud-title hud-title--gold">
                      업적 진행도
                    </span>
                    <span className="font-mono text-white tabular-nums">
                      {progress.unlocked} / {progress.total} (
                      {Math.round((progress.unlocked / progress.total) * 100)}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
                    <div
                      className="h-full w-full origin-left rounded-full bg-amber-400 transition-transform duration-500"
                      style={{
                        transform: `scaleX(${progress.total > 0 ? progress.unlocked / progress.total : 0})`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500 break-keep">
                    조건을 채우면 이름과 실제 역사 속 이야기가 열립니다.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', `전체 (${progress.total})`],
                      ['unlocked', `달성 (${progress.unlocked})`],
                      ['locked', `미달성 (${progress.total - progress.unlocked})`],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAchFilter(val)}
                      className={`min-h-9 rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        achFilter === val
                          ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                          : 'border-line text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAchievements.map((def) => {
                  const record = legacyState.unlockedAchievements[def.id];
                  const isUnlocked = Boolean(record);
                  const isMinigameEgg =
                    def.id === MINIGAME_100_GOALS_ACHIEVEMENT_ID &&
                    typeof def.progressTarget === 'number';
                  const currentGoals = isMinigameEgg
                    ? loadMinigameTotalGoals()
                    : 0;
                  const targetGoals = def.progressTarget ?? 100;
                  const clampedGoals = isUnlocked
                    ? Math.max(currentGoals, targetGoals)
                    : Math.min(currentGoals, targetGoals);
                  const pctGoals = isMinigameEgg
                    ? Math.min(100, Math.round((clampedGoals / targetGoals) * 100))
                    : 0;

                  return (
                    <div
                      key={def.id}
                      className={`rounded-lg border p-4 ${
                        isUnlocked
                          ? 'border-amber-400/40 bg-panel'
                          : def.isEasterEgg
                            ? 'border-emerald-400/25 bg-canvas'
                            : 'border-line bg-canvas'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                              isUnlocked
                                ? 'bg-amber-500/10 text-amber-300'
                                : def.isEasterEgg
                                  ? 'bg-emerald-500/10 text-emerald-300'
                                  : 'bg-raised text-slate-400'
                            }`}
                          >
                            {def.isEasterEgg
                              ? `EX · ${def.categoryLabel}`
                              : `#${String(def.index).padStart(2, '0')} · ${def.categoryLabel}`}
                          </span>
                          {def.isEasterEgg && (
                            <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 whitespace-nowrap">
                              히든
                            </span>
                          )}
                        </div>
                        {isUnlocked ? (
                          <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">
                            달성
                          </span>
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-slate-500" />
                        )}
                      </div>

                      {isUnlocked ? (
                        <div className="mt-2.5 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-sm font-extrabold text-white break-keep">
                            <Award className="h-4 w-4 shrink-0 text-amber-400" />
                            {def.title}
                          </div>
                          <p className="text-[11px] font-semibold text-emerald-300 break-keep">
                            {def.conditionText}
                          </p>
                          <p className="text-[11px] leading-relaxed text-slate-400 break-keep">
                            {def.motif}
                          </p>
                          {isMinigameEgg && (
                            <div className="pt-1">
                              <div className="flex items-center justify-between text-[10px] font-mono text-amber-300 tabular-nums">
                                <span>누적 득점</span>
                                <span>
                                  {Math.max(currentGoals, targetGoals)} / {targetGoals}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised">
                                <div
                                  className="h-full rounded-full bg-amber-400"
                                  style={{ width: '100%' }}
                                />
                              </div>
                            </div>
                          )}
                          <div className="border-t border-line pt-1.5 text-[10px] text-slate-500">
                            {record.clubName} · {formatShortDate(record.unlockedAt)}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2.5 space-y-1.5">
                          <div className="font-mono text-sm font-black tracking-widest text-slate-500">
                            ???
                          </div>
                          <p className="text-xs font-medium text-slate-300 break-keep">
                            힌트 · {def.hint}
                          </p>
                          {isMinigameEgg ? (
                            <div className="pt-1">
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                                <span className="text-emerald-300 font-semibold">누적 득점</span>
                                <span>
                                  {clampedGoals} / {targetGoals} ({pctGoals}%)
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised">
                                <div
                                  className="h-full w-full origin-left rounded-full bg-emerald-400 transition-transform duration-300"
                                  style={{ transform: `scaleX(${pctGoals / 100})` }}
                                />
                              </div>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {inspectedPlayer && (() => {
        const activePitch = historicalPitchData
          ? {
              formation: selectedHistorical!.formation,
              starters: selectedHistorical!.starters,
              slotSynergies: historicalPitchData.chem.slotSynergies,
              managerTraitId: selectedHistorical!.managerTraitId,
              managerRating: selectedHistorical!.managerRating,
            }
          : userEntryPitchData && selectedEntry
            ? {
                formation: selectedEntry.formation,
                starters: userEntryPitchData.starters,
                slotSynergies: userEntryPitchData.chem.slotSynergies,
                managerTraitId: selectedEntry.managerTraitId,
                managerRating: selectedEntry.managerRating,
              }
            : globalPitchData && selectedGlobal
              ? {
                  formation: selectedGlobal.formation,
                  starters: globalPitchData.starters,
                  slotSynergies: globalPitchData.chem.slotSynergies,
                  managerTraitId: selectedGlobal.managerTraitId,
                  managerRating: selectedGlobal.managerRating,
                }
              : null;
        const starterIdx = activePitch
          ? activePitch.starters.findIndex((p) => p?.id === inspectedPlayer.id)
          : -1;
        const slotSubPos =
          activePitch && starterIdx >= 0
            ? FORMATIONS[activePitch.formation]?.slots[starterIdx]?.subPosition
            : undefined;
        const slotSyn = activePitch
          ? (Object.values(activePitch.slotSynergies).find(
              (s) => s.playerId === inspectedPlayer.id,
            ) ?? null)
          : null;
        return (
          <PlayerDetailModal
            player={inspectedPlayer}
            slotSubPosition={slotSubPos}
            slotSynergy={slotSyn}
            managerTraitId={activePitch?.managerTraitId ?? null}
            managerRating={activePitch?.managerRating}
            ignoreSeasonCondition
            onClose={() => setInspectedPlayer(null)}
          />
        );
      })()}
    </div>
  );
}
