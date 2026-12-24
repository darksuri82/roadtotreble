import {
  Award,
  Globe,
  RefreshCw,
  Swords,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { isTierRankingEligible, resolveDisplayTier } from '../../engine/clubTierEngine';
import { resolveEquippedCabinet, resolveShownRelics } from '../../engine/masteryEngine';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import {
  adaptDynastyRankingToDreamOpponent,
  fetchAllTimeDynastyRankings,
  fetchGlobalDynastyRankings,
  formatKstDisplayDate,
  GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT,
  GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT,
  mergeWeeklyIntoAllTimeDynastyEntries,
  reconstructSquadFromDynastyRanking,
} from '../../services/globalRankingService';
import { useGame } from '../../store/GameContext';
import type {
  DynastyHallOfFameEntry,
  GlobalDynastyRankingEntry,
} from '../../types/dynasty';
import {
  DEFAULT_MANAGER_AVATAR,
  type ManagerAvatarConfig,
} from '../../types/game';
import { loadActiveUserProfile } from '../../utils/clubPresets';
import { ClubTierBadge, PreviousRuleBadge } from '../club/ClubTierBadge';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { RankingListSkeleton } from '../common/Skeletons';
import {
  DynastyArchiveDetailView,
  type DynastyArchiveViewData,
} from './DynastyArchiveDetailView';

function resolveDisplayAvatar(
  avatar: ManagerAvatarConfig | null | undefined,
  fallback: ManagerAvatarConfig,
): ManagerAvatarConfig {
  if (avatar && avatar.skinTone && avatar.hairStyle && avatar.outfit) {
    return avatar;
  }
  return fallback;
}

export function DynastyRankingPanel() {
  const {
    state,
    legacyState,
    globalRankingsVersion,
    openDreamMatchWithGlobalOpponent,
    submitDynastyEntryToGlobal,
    removeDynastyArchiveEntry,
    setLegacyModalOpen,
  } = useGame();

  const [subTab, setSubTab] = useState<'weekly' | 'all_time' | 'local'>('weekly');
  const [localTier, setLocalTier] = useState<'all' | 'small'>('all');
  const [weeklyEntries, setWeeklyEntries] = useState<GlobalDynastyRankingEntry[]>(
    [],
  );
  const [allTimeEntries, setAllTimeEntries] = useState<
    GlobalDynastyRankingEntry[]
  >([]);
  const [allTimeCutoff, setAllTimeCutoff] = useState<number | null>(null);
  const [weekStartKey, setWeekStartKey] = useState<string>('');
  const [weekEndKey, setWeekEndKey] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [selectedGlobal, setSelectedGlobal] =
    useState<GlobalDynastyRankingEntry | null>(null);
  const [selectedLocal, setSelectedLocal] =
    useState<DynastyHallOfFameEntry | null>(null);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const fallbackUserAvatar: ManagerAvatarConfig =
    state.manager?.avatar ??
    loadActiveUserProfile().managerAvatar ??
    DEFAULT_MANAGER_AVATAR;

  const loadRankings = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const [weeklyRes, allTimeRes] = await Promise.all([
      fetchGlobalDynastyRankings(),
      fetchAllTimeDynastyRankings(),
    ]);
    setWeekStartKey(weeklyRes.weekStartKey);
    setWeekEndKey(weeklyRes.weekEndKey);
    if (weeklyRes.ok) {
      setWeeklyEntries(weeklyRes.entries);
    }
    if (allTimeRes.ok || weeklyRes.ok) {
      const mergedAllTime = mergeWeeklyIntoAllTimeDynastyEntries(
        allTimeRes.ok ? allTimeRes.entries : [],
        weeklyRes.ok ? weeklyRes.entries : [],
      );
      setAllTimeEntries(mergedAllTime.entries);
      setAllTimeCutoff(mergedAllTime.cutoffScore);
    }
    if (!weeklyRes.ok && !allTimeRes.ok) {
      setError(
        weeklyRes.error ??
          allTimeRes.error ??
          '왕조 랭킹을 불러오지 못했습니다.',
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured) return;
    void Promise.all([
      fetchGlobalDynastyRankings(),
      fetchAllTimeDynastyRankings(),
    ]).then(([weeklyRes, allTimeRes]) => {
      if (!active) return;
      setWeekStartKey(weeklyRes.weekStartKey);
      setWeekEndKey(weeklyRes.weekEndKey);
      if (weeklyRes.ok) {
        setWeeklyEntries(weeklyRes.entries);
      }
      if (allTimeRes.ok || weeklyRes.ok) {
        const mergedAllTime = mergeWeeklyIntoAllTimeDynastyEntries(
          allTimeRes.ok ? allTimeRes.entries : [],
          weeklyRes.ok ? weeklyRes.entries : [],
        );
        setAllTimeEntries(mergedAllTime.entries);
        setAllTimeCutoff(mergedAllTime.cutoffScore);
        setError(null);
      } else {
        setError(
          weeklyRes.error ??
            allTimeRes.error ??
            '왕조 랭킹을 불러오지 못했습니다.',
        );
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [globalRankingsVersion]);

  const localArchive = legacyState.dynastyArchive ?? [];
  const smallClubArchive = localArchive.filter((d) => d.clubTier === 'small');
  const shownArchive = localTier === 'small' ? smallClubArchive : localArchive;
  const isAllTimeTab = subTab === 'all_time';
  const activeGlobalEntries = isAllTimeTab ? allTimeEntries : weeklyEntries;

  // Detail View: Global Dynasty Entry
  if (selectedGlobal) {
    const { starters, bench } = reconstructSquadFromDynastyRanking(selectedGlobal);
    const viewData: DynastyArchiveViewData = {
      id: selectedGlobal.id,
      previousRule: !isTierRankingEligible(selectedGlobal.finalSquadSnapshot.clubTier),
      rank: selectedGlobal.rank,
      grade: selectedGlobal.grade,
      dynastyScore: selectedGlobal.dynastyScore,
      scoreBreakdown: selectedGlobal.scoreBreakdown,
      clubProfile: selectedGlobal.clubProfile,
      managerName: selectedGlobal.managerName,
      managerAvatar: selectedGlobal.managerAvatar,
      managerTraitId: selectedGlobal.managerTraitId,
      managerRating: selectedGlobal.managerRating,
      leagueId: selectedGlobal.leagueId,
      leagueKoreanName: selectedGlobal.leagueKoreanName,
      formation: selectedGlobal.formation,
      defaultTactic: selectedGlobal.defaultTactic,
      totalTrophies: selectedGlobal.totalTrophies,
      leagueTitles: selectedGlobal.leagueTitles,
      cupTitles: selectedGlobal.cupTitles,
      uclTitles: selectedGlobal.uclTitles,
      trebleCount: selectedGlobal.trebleCount,
      hasLeagueThreepeat: selectedGlobal.hasLeagueThreepeat,
      hasUclThreepeat: selectedGlobal.hasUclThreepeat,
      awakenedCount: selectedGlobal.awakenedCount,
      youthAwakenedCount: selectedGlobal.youthAwakenedCount,
      seasonSnapshots: selectedGlobal.seasonSummaries,
      dynastyBestXi: selectedGlobal.dynastyBestXi,
      finalStarters: starters,
      finalBench: bench,
      dynastyStory: selectedGlobal.dynastyStory,
      trophyCabinet: selectedGlobal.trophyCabinet,
      dynastyPlayerLedger: selectedGlobal.dynastyPlayerLedger,
    };

    return (
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedGlobal(null)}
            className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
          >
            {selectedGlobal.boardSource === 'all_time'
              ? '← 역대 왕조 랭킹'
              : '← 주간 왕조 랭킹'}
          </button>
          <button
            type="button"
            onClick={() => {
              const adapted = adaptDynastyRankingToDreamOpponent(selectedGlobal);
              setLegacyModalOpen(false);
              openDreamMatchWithGlobalOpponent(adapted);
            }}
            className="btn-primary min-h-9 px-4 py-2 text-xs"
          >
            <Swords className="w-3.5 h-3.5" />
            이 팀과 드림 매치
          </button>
        </div>

        <DynastyArchiveDetailView data={viewData} />
      </div>
    );
  }

  // Detail View: Local Dynasty Archive Entry
  if (selectedLocal) {
    const safeLocalAvatar = resolveDisplayAvatar(
      selectedLocal.managerAvatar,
      fallbackUserAvatar,
    );
    const viewData: DynastyArchiveViewData = {
      id: selectedLocal.id,
      clubTier: resolveDisplayTier(selectedLocal.clubTier),
      grade: selectedLocal.dynastyScore.grade,
      dynastyScore: selectedLocal.dynastyScore.totalScore,
      scoreBreakdown: selectedLocal.dynastyScore,
      clubProfile: selectedLocal.userClub,
      managerName: selectedLocal.managerName,
      managerAvatar: safeLocalAvatar,
      managerTraitId: selectedLocal.managerTraitId,
      managerRating: selectedLocal.managerRating,
      leagueId: selectedLocal.leagueId,
      leagueKoreanName: selectedLocal.leagueKoreanName,
      formation: selectedLocal.formation,
      defaultTactic: selectedLocal.defaultTactic,
      totalTrophies: selectedLocal.totalTrophies,
      leagueTitles: selectedLocal.leagueTitles,
      cupTitles: selectedLocal.cupTitles,
      uclTitles: selectedLocal.uclTitles,
      trebleCount: selectedLocal.trebleCount,
      hasLeagueThreepeat: selectedLocal.hasLeagueThreepeat,
      hasUclThreepeat: selectedLocal.hasUclThreepeat,
      awakenedCount: selectedLocal.awakenedCount,
      youthAwakenedCount: selectedLocal.youthAwakenedCount,
      seasonSnapshots: selectedLocal.seasonSnapshots,
      dynastyBestXi: selectedLocal.dynastyBestXi,
      finalStarters: selectedLocal.finalStarters,
      finalBench: selectedLocal.finalBench,
      dynastyStory: selectedLocal.dynastyStory,
      trophyCabinet: selectedLocal.trophyCabinet,
      epilogueBetrayals: selectedLocal.epilogueBetrayals,
      dynastyPlayerLedger: selectedLocal.dynastyPlayerLedger,
    };

    return (
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedLocal(null);
              setSubmitMsg(null);
            }}
            className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
          >
            ← 내 왕조 아카이브 목록
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {!isTierRankingEligible(selectedLocal.clubTier) && isSupabaseConfigured && (
              <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
                글로벌 랭킹은 스몰클럽 전용
              </span>
            )}
            {!selectedLocal.fullFiveLeaguePool &&
              isTierRankingEligible(selectedLocal.clubTier) &&
              isSupabaseConfigured && (
              <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
                5대 리그 미포함 · 등록 불가
              </span>
            )}
            {selectedLocal.fullFiveLeaguePool &&
              isTierRankingEligible(selectedLocal.clubTier) &&
              isSupabaseConfigured && (
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  const res = await submitDynastyEntryToGlobal({
                    ...selectedLocal,
                    managerAvatar: safeLocalAvatar,
                  });
                  setSubmitting(false);
                  if (!res.ok) {
                    setSubmitMsg(res.error ?? '왕조 랭킹에 올리지 못했습니다.');
                    return;
                  }
                  const parts: string[] = [];
                  if (res.entered && res.rank) {
                    parts.push(`주간 ${res.rank}위`);
                  }
                  if (res.allTimeEntered && res.allTimeRank) {
                    parts.push(`역대 ${res.allTimeRank}위`);
                  }
                  setSubmitMsg(
                    parts.length > 0
                      ? `등록했습니다 · ${parts.join(' · ')}`
                      : `주간 TOP ${GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}에도 역대 TOP ${GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}에도 들지 못했습니다.`,
                  );
                }}
                className="btn-ghost border-sky-400/40 text-sky-200 hover:bg-sky-500/10 min-h-9 px-3 py-1.5 text-xs"
              >
                <Upload className="w-3.5 h-3.5" />
                {submitting ? '올리는 중' : '왕조 랭킹 등록'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const asGlobal: GlobalDynastyRankingEntry = {
                  id: selectedLocal.id,
                  dynastyRunId: selectedLocal.dynastyRunId,
                  ruleEra: selectedLocal.ruleEra,
                  rankingWeekStart: weekStartKey || 'local',
                  rank: 1,
                  dynastyScore: selectedLocal.dynastyScore.totalScore,
                  grade: selectedLocal.dynastyScore.grade,
                  clubName: selectedLocal.userClub.name,
                  managerName: selectedLocal.managerName,
                  leagueId: selectedLocal.leagueId,
                  leagueKoreanName: selectedLocal.leagueKoreanName,
                  totalTrophies: selectedLocal.totalTrophies,
                  leagueTitles: selectedLocal.leagueTitles,
                  cupTitles: selectedLocal.cupTitles,
                  uclTitles: selectedLocal.uclTitles,
                  trebleCount: selectedLocal.trebleCount,
                  hasLeagueThreepeat: selectedLocal.hasLeagueThreepeat,
                  hasUclThreepeat: selectedLocal.hasUclThreepeat,
                  awakenedCount: selectedLocal.awakenedCount,
                  youthAwakenedCount: selectedLocal.youthAwakenedCount,
                  formation: selectedLocal.formation,
                  defaultTactic: selectedLocal.defaultTactic,
                  managerTraitId: selectedLocal.managerTraitId,
                  managerRating: selectedLocal.managerRating,
                  teamAvgOvr: selectedLocal.finalTeamAvgOvr,
                  chemistry: selectedLocal.finalChemistry,
                  clubProfile: selectedLocal.userClub,
                  managerAvatar: safeLocalAvatar,
                  seasonSummaries: selectedLocal.seasonSnapshots,
                  dynastyBestXi: selectedLocal.dynastyBestXi,
                  scoreBreakdown: selectedLocal.dynastyScore,
                  finalSquadSnapshot: {
                    ruleEra: selectedLocal.ruleEra,
                    fullFiveLeaguePool: selectedLocal.fullFiveLeaguePool,
                    ...(selectedLocal.clubTier ? { clubTier: selectedLocal.clubTier } : {}),
                    starters: selectedLocal.finalStarters.map((p) => ({
                      id: p.id,
                      name: p.name,
                      ovr: p.ovr,
                      position: p.position,
                      mainPositions: [...p.mainPositions],
                      isLegend: p.isLegend,
                      ...(typeof p.age === 'number' ? { age: p.age } : {}),
                      ...(p.classicEra ? { classicEra: p.classicEra } : {}),
                      ...(p.awakening ? { awakening: p.awakening } : {}),
                    })),
                    bench: selectedLocal.finalBench.map((p) => ({
                      id: p.id,
                      name: p.name,
                      ovr: p.ovr,
                      position: p.position,
                      mainPositions: [...p.mainPositions],
                      isLegend: p.isLegend,
                      ...(typeof p.age === 'number' ? { age: p.age } : {}),
                      ...(p.classicEra ? { classicEra: p.classicEra } : {}),
                      ...(p.awakening ? { awakening: p.awakening } : {}),
                    })),
                  },
                  achievedAt: selectedLocal.completedAt,
                };
                setLegacyModalOpen(false);
                openDreamMatchWithGlobalOpponent(
                  adaptDynastyRankingToDreamOpponent(asGlobal),
                );
              }}
              className="btn-primary min-h-9 px-3.5 py-1.5 text-xs"
            >
              <Swords className="w-3.5 h-3.5" />
              내 왕조와 드림 매치
            </button>
          </div>
        </div>

        {submitMsg && (
          <div className="rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200 break-keep">
            {submitMsg}
          </div>
        )}

        <DynastyArchiveDetailView
          data={viewData}
          fallbackAvatar={fallbackUserAvatar}
          cabinetTheme={resolveEquippedCabinet(legacyState.mastery)}
          relics={resolveShownRelics(legacyState.mastery)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Sub-tabs: Global Weekly TOP 30 vs Global All-Time TOP 30 vs Local Dynasty Archive */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 basis-60 items-center gap-4 overflow-x-auto border-b border-line">
          <button
            id="dynasty-ranking-tab-weekly"
            type="button"
            onClick={() => setSubTab('weekly')}
            className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              subTab === 'weekly'
                ? 'border-sky-400 text-sky-200'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            <span>주간 왕조 TOP {GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}</span>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                subTab === 'weekly'
                  ? 'bg-sky-400/20 text-sky-100'
                  : 'bg-raised text-slate-500'
              }`}
            >
              {weeklyEntries.length}/{GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}
            </span>
          </button>
          <button
            id="dynasty-ranking-tab-all-time"
            type="button"
            onClick={() => setSubTab('all_time')}
            className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              subTab === 'all_time'
                ? 'border-amber-400 text-amber-200'
                : 'border-transparent text-amber-300/75 hover:text-amber-200'
            }`}
          >
            <Award className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>역대 왕조 TOP {GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}</span>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                subTab === 'all_time'
                  ? 'bg-amber-400/25 text-amber-100'
                  : 'bg-raised text-amber-300/75'
              }`}
            >
              {allTimeEntries.length}/{GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('local')}
            className={`inline-flex min-h-9 shrink-0 items-center border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              subTab === 'local'
                ? 'border-emerald-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            내 왕조 아카이브 ({localArchive.length})
          </button>
        </div>

        {subTab !== 'local' && (
          <div className="flex min-w-0 items-center gap-2 text-[11px] text-slate-400">
            <span className="min-w-0 break-keep tabular-nums">
              스몰클럽 전용 ·{' '}
              {isAllTimeTab
                ? allTimeEntries.length >= GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT && allTimeCutoff !== null
                  ? `${GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}위 ${allTimeCutoff.toLocaleString()}점`
                  : '초기화 없음'
                : weekStartKey && weekEndKey
                  ? `${weekStartKey.slice(5).replace('-', '.')} ~ ${weekEndKey.slice(5).replace('-', '.')}`
                  : '월요일 0시 초기화'}
            </span>
            <InfoHelpButton
              title="왕조 랭킹 기준"
              align="right"
              guideTab="legacy"
              guideSection="guide-legacy-hof"
              items={[
                '스몰클럽으로 시작해 시즌 1에서 5대 리그를 모두 고르고 3시즌을 마친 왕조만 올릴 수 있습니다.',
                '중위권·빅클럽 왕조는 [내 왕조 아카이브]에 남습니다.',
                `주간 TOP ${GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}: 매주 월요일 0시에 초기화합니다.`,
                `역대 TOP ${GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}: 초기화하지 않습니다. 시즌 1 랭킹과 따로 집계합니다.`,
                '팀을 누르면 시즌별 명단과 트로피를 보고 드림 매치로 붙을 수 있습니다.',
              ]}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadRankings()}
              className="btn-ghost h-9 w-9 shrink-0 p-0"
              title="새로고침"
              aria-label="왕조 랭킹 새로고침"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {subTab !== 'local' ? (
        !isSupabaseConfigured ? (
          <div className="empty-state py-10">
            <Globe className="mb-1 h-8 w-8 text-slate-600" />
            <p className="text-sm font-bold text-slate-300">랭킹 서버에 연결되어 있지 않습니다.</p>
            <p className="text-xs text-slate-500">내 왕조 아카이브와 싱글플레이는 그대로 쓸 수 있습니다.</p>
          </div>
        ) : loading && activeGlobalEntries.length === 0 ? (
          <RankingListSkeleton rows={5} />
        ) : error && activeGlobalEntries.length === 0 ? (
          <div className="empty-state gap-2 border-rose-500/35 py-8">
            <p className="text-sm font-bold text-rose-200 break-keep">{error}</p>
            <button
              type="button"
              onClick={() => void loadRankings()}
              className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              다시 시도
            </button>
          </div>
        ) : activeGlobalEntries.length === 0 ? (
          <div className="empty-state break-keep">
            {isAllTimeTab ? '아직 오른 왕조가 없습니다.' : '이번 주에 오른 왕조가 없습니다.'}{' '}
            스몰클럽으로 3시즌을 마치면 도전할 수 있습니다.
          </div>
        ) : (
          <div className="space-y-2">
            {error && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-500/35 bg-rose-500/[0.07] px-3 py-2 text-xs text-rose-200">
                <span className="break-keep">{error}</span>
                <button
                  type="button"
                  onClick={() => void loadRankings()}
                  className="btn-ghost min-h-9 px-2.5 py-1 text-[11px]"
                >
                  다시 시도
                </button>
              </div>
            )}
            {activeGlobalEntries.map((entry) => {
              const achievedDate = formatKstDisplayDate(entry.achievedAt);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedGlobal(entry)}
                  className="flex w-full flex-wrap items-center justify-between gap-2.5 text-left rounded-lg border border-line bg-canvas hover:border-amber-400/45 hover:bg-raised px-3 py-2.5 cursor-pointer transition-colors duration-150"
                >
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md border border-amber-400/40 bg-amber-500/10 font-display text-xs font-black text-amber-200 shrink-0 tabular-nums">
                      {entry.rank}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-raised">
                        <PixelManagerAvatar
                          avatar={resolveDisplayAvatar(
                            entry.managerAvatar,
                            DEFAULT_MANAGER_AVATAR,
                          )}
                          clubPrimaryColor={entry.clubProfile.primaryColor}
                          clubSecondaryColor={entry.clubProfile.secondaryColor}
                          size={26}
                        />
                      </div>
                      <JerseySvg
                        primaryColor={entry.clubProfile.primaryColor}
                        secondaryColor={entry.clubProfile.secondaryColor}
                        pattern={entry.clubProfile.pattern}
                        label={entry.clubProfile.shortName}
                        size={26}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                          {entry.clubName}
                        </span>
                        <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-px text-[10px] font-black text-amber-200 whitespace-nowrap">
                          {entry.grade}
                        </span>
                        {!isTierRankingEligible(entry.finalSquadSnapshot.clubTier) && (
                          <PreviousRuleBadge />
                        )}
                        {entry.hasLeagueThreepeat && (
                          <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-px text-[10px] font-extrabold text-emerald-200 whitespace-nowrap">
                            리그 3년 연속
                          </span>
                        )}
                        {entry.hasUclThreepeat && (
                          <span className="rounded border border-violet-400/40 bg-violet-500/15 px-1.5 py-px text-[10px] font-extrabold text-violet-200 whitespace-nowrap">
                            UCL 3년 연속
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 break-keep">
                        {entry.managerName} · {entry.leagueKoreanName} ·{' '}
                        트로피 {entry.totalTrophies}개 · 각성 {entry.awakenedCount}명
                        {isAllTimeTab && achievedDate ? ` · ${achievedDate}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0 ml-auto">
                    <div className="font-display text-base sm:text-lg font-black text-amber-300">
                      {entry.dynastyScore.toLocaleString()}
                      <span className="ml-0.5 text-[10px] font-bold text-slate-500">점</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : localArchive.length === 0 ? (
        <div className="empty-state">
          아직 3시즌을 마친 왕조가 없습니다. 시즌 결산에서 [다음 시즌 왕조 이어가기]를 누르면 이어집니다.
        </div>
      ) : (
        <div className="space-y-2">
          <SegmentedTabs
            ariaLabel="내 왕조 아카이브 체급"
            semantics="toggle"
            size="sm"
            value={localTier}
            onChange={setLocalTier}
            className="max-w-xs"
            items={[
              { id: 'all', label: `전체 (${localArchive.length})` },
              { id: 'small', label: `스몰클럽 (${smallClubArchive.length})` },
            ]}
          />
          {shownArchive.length === 0 && (
            <div className="empty-state">아직 스몰클럽으로 완주한 3시즌 왕조가 없습니다.</div>
          )}
          {shownArchive.map((d) => {
            const safeAvatar = resolveDisplayAvatar(
              d.managerAvatar,
              fallbackUserAvatar,
            );
            return (
              <div
                key={d.dynastyRunId}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas hover:border-emerald-400/45 hover:bg-raised px-3 py-2.5 transition-colors duration-150"
              >
                <button
                  type="button"
                  onClick={() => setSelectedLocal(d)}
                  className="flex-1 flex items-center justify-between gap-2.5 text-left cursor-pointer min-w-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md bg-raised">
                        <PixelManagerAvatar
                          avatar={safeAvatar}
                          clubPrimaryColor={d.userClub.primaryColor}
                          clubSecondaryColor={d.userClub.secondaryColor}
                          size={26}
                        />
                      </div>
                      <JerseySvg
                        primaryColor={d.userClub.primaryColor}
                        secondaryColor={d.userClub.secondaryColor}
                        pattern={d.userClub.pattern}
                        label={d.userClub.shortName}
                        size={26}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                          {d.userClub.name}
                        </span>
                        <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-px text-[10px] font-black text-amber-200 whitespace-nowrap">
                          {d.dynastyScore.grade}
                        </span>
                        <ClubTierBadge tier={d.clubTier} />
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 break-keep">
                        {d.managerName} · {d.leagueKoreanName} · 각성 {d.awakenedCount}명
                      </div>
                      <div className="text-[11px] text-slate-400 break-keep tabular-nums">
                        트로피 {d.totalTrophies}개 (리그 {d.leagueTitles} · 컵 {d.cupTitles} · UCL {d.uclTitles})
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="font-display text-lg font-black text-amber-300 leading-none">
                      {d.dynastyScore.totalScore.toLocaleString()}
                      <span className="ml-0.5 text-[10px] font-bold text-slate-500">점</span>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeDynastyArchiveEntry(d.dynastyRunId)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-slate-500 transition-colors duration-150 hover:border-rose-500/45 hover:text-rose-300 cursor-pointer shrink-0"
                  title="왕조 기록 삭제"
                  aria-label={`${d.userClub.name} 왕조 기록 삭제`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
