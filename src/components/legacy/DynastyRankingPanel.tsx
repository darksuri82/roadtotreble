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
            className="btn-ghost min-h-[32px] px-3 py-1.5 text-xs"
          >
            {selectedGlobal.boardSource === 'all_time'
              ? '← 역대 왕조 랭킹 목록'
              : '← 주간 왕조 랭킹 목록'}
          </button>
          <button
            type="button"
            onClick={() => {
              const adapted = adaptDynastyRankingToDreamOpponent(selectedGlobal);
              setLegacyModalOpen(false);
              openDreamMatchWithGlobalOpponent(adapted);
            }}
            className="btn-primary min-h-[36px] px-4 py-2 text-xs"
          >
            <Swords className="w-3.5 h-3.5" />
            시즌 3 왕조 팀과 1대1 드림 매치 도전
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
            className="btn-ghost min-h-[32px] px-3 py-1.5 text-xs"
          >
            ← 내 왕조 아카이브 목록
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {!isTierRankingEligible(selectedLocal.clubTier) && isSupabaseConfigured && (
              <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
                글로벌 랭킹은 스몰클럽 전용
              </span>
            )}
            {selectedLocal.fullFiveLeaguePool &&
              isTierRankingEligible(selectedLocal.clubTier) &&
              isSupabaseConfigured && (
              <button
                type="button"
                onClick={async () => {
                  const res = await submitDynastyEntryToGlobal({
                    ...selectedLocal,
                    managerAvatar: safeLocalAvatar,
                  });
                  if (!res.ok) {
                    setSubmitMsg(res.error ?? '왕조 랭킹 등록에 실패했습니다.');
                    return;
                  }
                  const parts: string[] = [];
                  if (res.entered && res.rank) {
                    parts.push(`주간 #${res.rank}`);
                  }
                  if (res.allTimeEntered && res.allTimeRank) {
                    parts.push(`역대 #${res.allTimeRank}`);
                  }
                  setSubmitMsg(
                    parts.length > 0
                      ? `✅ 왕조 랭킹 ${parts.join(' · ')} 등록 완료!`
                      : '이번 주·역대 TOP 30 커트라인에 도달하지 못했습니다.',
                  );
                }}
                className="btn-ghost border-sky-400/40 text-sky-200 hover:bg-sky-500/10 min-h-[32px] px-3 py-1.5 text-xs"
              >
                <Upload className="w-3.5 h-3.5" />
                글로벌 랭킹 제출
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
              className="btn-primary min-h-[32px] px-3.5 py-1.5 text-xs"
            >
              <Swords className="w-3.5 h-3.5" />
              셀프 드림 매치 도전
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
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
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
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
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
            className={`inline-flex min-h-[36px] shrink-0 items-center border-b-2 px-0.5 text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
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
              {isAllTimeTab
                ? `영구 누적 TOP ${GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT} (리셋 없음)${
                    allTimeEntries.length >= GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT &&
                    allTimeCutoff !== null
                      ? ` · 30위 컷 ${allTimeCutoff.toLocaleString()} PTS`
                      : ''
                  }`
                : `KST 주간 리셋 (${weekStartKey || '월'} ~ ${weekEndKey || '일'}) · 단판 랭킹 완전 분리`}
            </span>
            <InfoHelpButton
              title="글로벌 주간 · 역대 왕조 랭킹 (TOP 30)"
              align="right"
              guideTab="legacy"
              guideSection="guide-legacy-hof"
              items={[
                '3시즌 왕조를 완주한 커리어 전용 랭킹이며, 기존 단일 시즌(시즌 1) 랭킹과 완전히 분리됩니다.',
                `주간 왕조 TOP ${GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}: 매주 월요일 00:00(KST) 초기화 · 이번 주 최고 왕조 경쟁`,
                `역대 왕조 TOP ${GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}: 주간 리셋 없이 영구 보존되는 역대 최고 왕조 명예 기록`,
                '시즌 1부터 5대 리그 드래프트 풀을 모두 선택한 커리어만 등록 가능하며, 랭킹 팀을 눌러 왕조 스토리·트로피 보관함·시즌 1~3 피치 및 1대1 드림 매치에 도전할 수 있습니다.',
              ]}
            />
            <button
              type="button"
              onClick={loadRankings}
              className="btn-ghost h-8 w-8 shrink-0 p-0"
              title="새로고침"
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
            <p className="text-sm font-bold text-slate-300">글로벌 랭킹 서버가 연결되어 있지 않습니다.</p>
            <p className="text-xs text-slate-500">로컬 명예의 전당과 싱글플레이는 정상적으로 이용할 수 있습니다.</p>
          </div>
        ) : loading ? (
          <div className="empty-state">
            <span>
              {isAllTimeTab
                ? '글로벌 역대 왕조 랭킹을 불러오는 중...'
                : '글로벌 주간 왕조 랭킹을 불러오는 중...'}
            </span>
            <span className="skeleton-line w-40 max-w-full" />
            <span className="skeleton-line w-28 max-w-full" />
          </div>
        ) : error ? (
          <div className="empty-state">
            <div>{error}</div>
            <div className="text-[11px] text-slate-500">
              3시즌 왕조를 완주하면 내 왕조 아카이브에 자동 보관됩니다.
            </div>
          </div>
        ) : activeGlobalEntries.length === 0 ? (
          <div className="empty-state">
            {isAllTimeTab
              ? '아직 등록된 역대 3시즌 왕조 기록이 없습니다.'
              : '이번 주 등록된 3시즌 왕조 기록이 아직 없습니다.'}
          </div>
        ) : (
          <div className="space-y-2">
            {activeGlobalEntries.map((entry) => {
              const achievedDate = formatKstDisplayDate(entry.achievedAt);
              return (
                <div
                  key={entry.id}
                  onClick={() => setSelectedGlobal(entry)}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-line bg-canvas hover:border-amber-400/45 hover:bg-raised px-3 py-2.5 cursor-pointer transition-colors duration-150"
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
                        {isAllTimeTab && achievedDate && (
                          <span className="rounded border border-amber-400/25 bg-amber-500/10 px-1.5 py-px font-mono text-[9.5px] font-bold text-amber-200/90 whitespace-nowrap tabular-nums">
                            {achievedDate}
                          </span>
                        )}
                        {entry.hasLeagueThreepeat && (
                          <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-px text-[9.5px] font-extrabold text-emerald-200 whitespace-nowrap">
                            리그 3연패
                          </span>
                        )}
                        {entry.hasUclThreepeat && (
                          <span className="rounded border border-violet-400/40 bg-violet-500/15 px-1.5 py-px text-[9.5px] font-extrabold text-violet-200 whitespace-nowrap">
                            UCL 3연패
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {entry.managerName} · {entry.leagueKoreanName} ·{' '}
                        <Trophy className="inline w-3 h-3 text-amber-400 -mt-0.5" />{' '}
                        {entry.totalTrophies}관왕 · 각성 {entry.awakenedCount}명
                      </div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0 ml-auto">
                    <div className="font-display text-base sm:text-lg font-black text-amber-300">
                      {entry.dynastyScore.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      보관함 · 시즌 1~3 피치
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : localArchive.length === 0 ? (
        <div className="empty-state">
          아직 완주한 3시즌 왕조 기록이 없습니다. 시즌 1 종료 후 [다음 시즌 왕조 이어가기]로 3시즌 왕조에 도전해 보세요!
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
                      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-raised">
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
                        <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-px text-[10px] font-black text-amber-200 whitespace-nowrap">
                          {d.dynastyScore.grade}
                        </span>
                        <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                          {d.userClub.name}
                        </span>
                        <ClubTierBadge tier={d.clubTier} />
                        <span className="text-[11px] text-slate-400 whitespace-nowrap">
                          ({d.leagueKoreanName})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {d.managerName} · 3시즌 {d.totalTrophies}관왕 (리그 {d.leagueTitles} · 컵 {d.cupTitles} · UCL {d.uclTitles}) · 각성 {d.awakenedCount}명
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="font-display text-lg font-black text-amber-300 leading-none">
                      {d.dynastyScore.totalScore.toLocaleString()}
                    </div>
                    <div className="text-[9.5px] text-slate-500 mt-0.5">
                      스토리 · 보관함 · 피치
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeDynastyArchiveEntry(d.dynastyRunId)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-slate-500 transition-colors duration-150 hover:border-rose-500/45 hover:text-rose-300 cursor-pointer shrink-0"
                  title="아카이브 삭제"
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
