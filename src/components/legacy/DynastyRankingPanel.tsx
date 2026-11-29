import {
  Crown,
  Globe,
  RefreshCw,
  Swords,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import {
  adaptDynastyRankingToDreamOpponent,
  fetchGlobalDynastyRankings,
  GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT,
  reconstructSquadFromDynastyRanking,
} from '../../services/globalRankingService';
import { useGame } from '../../store/GameContext';
import type {
  DynastyHallOfFameEntry,
  GlobalDynastyRankingEntry,
} from '../../types/dynasty';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { calculateChemistry } from '../../engine/chemistryEngine';

export function DynastyRankingPanel() {
  const {
    legacyState,
    globalRankingsVersion,
    openDreamMatchWithGlobalOpponent,
    submitDynastyEntryToGlobal,
    removeDynastyArchiveEntry,
    setLegacyModalOpen,
  } = useGame();

  const [subTab, setSubTab] = useState<'global' | 'local'>('global');
  const [entries, setEntries] = useState<GlobalDynastyRankingEntry[]>([]);
  const [weekStartKey, setWeekStartKey] = useState<string>('');
  const [weekEndKey, setWeekEndKey] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [selectedGlobal, setSelectedGlobal] =
    useState<GlobalDynastyRankingEntry | null>(null);
  const [selectedLocal, setSelectedLocal] =
    useState<DynastyHallOfFameEntry | null>(null);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);

  const loadRankings = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await fetchGlobalDynastyRankings();
    setWeekStartKey(res.weekStartKey);
    setWeekEndKey(res.weekEndKey);
    if (res.ok) {
      setEntries(res.entries);
    } else {
      setError(res.error ?? '왕조 랭킹을 불러오지 못했습니다.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured) return;
    void fetchGlobalDynastyRankings().then((res) => {
      if (!active) return;
      setWeekStartKey(res.weekStartKey);
      setWeekEndKey(res.weekEndKey);
      if (res.ok) {
        setEntries(res.entries);
        setError(null);
      } else {
        setError(res.error ?? '왕조 랭킹을 불러오지 못했습니다.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [globalRankingsVersion]);

  const localArchive = legacyState.dynastyArchive ?? [];

  // Detail View: Global Dynasty Entry
  if (selectedGlobal) {
    const { starters, bench } = reconstructSquadFromDynastyRanking(selectedGlobal);
    const chem = calculateChemistry(
      selectedGlobal.formation,
      starters,
      selectedGlobal.defaultTactic,
      selectedGlobal.managerTraitId,
      selectedGlobal.managerRating,
    );
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedGlobal(null)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            ← 주간 왕조 랭킹 목록
          </button>
          <button
            type="button"
            onClick={() => {
              const adapted = adaptDynastyRankingToDreamOpponent(selectedGlobal);
              setLegacyModalOpen(false);
              openDreamMatchWithGlobalOpponent(adapted);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
          >
            <Swords className="w-3.5 h-3.5" />
            시즌 3 왕조 팀과 1대1 드림 매치 도전
          </button>
        </div>

        <div className="rounded-2xl border border-amber-400/40 bg-[#0b1018] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <JerseySvg
                primaryColor={selectedGlobal.clubProfile.primaryColor}
                secondaryColor={selectedGlobal.clubProfile.secondaryColor}
                pattern={selectedGlobal.clubProfile.pattern}
                label={selectedGlobal.clubProfile.shortName}
                size={44}
              />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-amber-400 px-1.5 py-px text-[10px] font-black text-slate-950">
                    #{selectedGlobal.rank} · {selectedGlobal.grade}
                  </span>
                  <span className="text-sm font-extrabold text-white">
                    {selectedGlobal.clubName}
                  </span>
                </div>
                <div className="text-xs text-slate-400">
                  {selectedGlobal.managerName} 감독 · {selectedGlobal.leagueKoreanName} · 3시즌{' '}
                  {selectedGlobal.totalTrophies}관왕
                </div>
              </div>
            </div>
            <div className="font-display text-2xl font-black text-amber-300 tabular-nums">
              {selectedGlobal.dynastyScore.toLocaleString()} PTS
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {selectedGlobal.seasonSummaries.map((sn) => (
              <div
                key={sn.seasonNumber}
                className="rounded-xl border border-slate-800 bg-[#111822] p-2.5 text-xs"
              >
                <div className="flex justify-between font-extrabold">
                  <span className="text-amber-300">시즌 {sn.seasonNumber}</span>
                  <span className="text-white tabular-nums">
                    {sn.seasonScore.totalScore.toLocaleString()}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  리그 {sn.finalLeagueRank}위 · 컵 {sn.cupResultLabel} · UCL {sn.uclResultLabel}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-extrabold text-white">
              시즌 3 최종 스쿼드 ({selectedGlobal.formation})
            </div>
            <PitchBoard
              formation={selectedGlobal.formation}
              starters={starters}
              bench={bench}
              chemistry={chem}
              managerTraitId={selectedGlobal.managerTraitId}
            />
          </div>
        </div>
      </div>
    );
  }

  // Detail View: Local Dynasty Archive Entry
  if (selectedLocal) {
    const chem = calculateChemistry(
      selectedLocal.formation,
      selectedLocal.finalStarters,
      selectedLocal.defaultTactic,
      selectedLocal.managerTraitId,
      selectedLocal.managerRating,
    );
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedLocal(null)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            ← 내 왕조 아카이브 목록
          </button>
          <div className="flex items-center gap-2">
            {selectedLocal.fullFiveLeaguePool && isSupabaseConfigured && (
              <button
                type="button"
                onClick={async () => {
                  const res = await submitDynastyEntryToGlobal(selectedLocal);
                  setSubmitMsg(
                    res.ok && res.entered && res.rank
                      ? `✅ 주간 왕조 랭킹 #${res.rank} 등록 완료!`
                      : res.error ?? '이번 주 30위 컷에 도달하지 못했습니다.',
                  );
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-extrabold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                주간 랭킹 제출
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
                  managerAvatar: selectedLocal.managerAvatar,
                  seasonSummaries: selectedLocal.seasonSnapshots,
                  dynastyBestXi: selectedLocal.dynastyBestXi,
                  scoreBreakdown: selectedLocal.dynastyScore,
                  finalSquadSnapshot: {
                    ruleEra: selectedLocal.ruleEra,
                    fullFiveLeaguePool: selectedLocal.fullFiveLeaguePool,
                    starters: selectedLocal.finalStarters.map((p) => ({
                      id: p.id,
                      name: p.name,
                      ovr: p.ovr,
                      position: p.position,
                      mainPositions: [...p.mainPositions],
                      isLegend: p.isLegend,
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
              className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              <Swords className="w-3.5 h-3.5" />
              셀프 드림 매치 도전
            </button>
          </div>
        </div>
        {submitMsg && (
          <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-200">
            {submitMsg}
          </div>
        )}
        <div className="rounded-2xl border border-amber-400/35 bg-[#0b1018] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold text-white">
                {selectedLocal.userClub.name} ({selectedLocal.dynastyScore.grade})
              </div>
              <div className="text-xs text-slate-400">
                3시즌 {selectedLocal.totalTrophies}관왕 · 각성 {selectedLocal.awakenedCount}명
              </div>
            </div>
            <div className="font-display text-2xl font-black text-amber-300 tabular-nums">
              {selectedLocal.dynastyScore.totalScore.toLocaleString()} PTS
            </div>
          </div>
          <PitchBoard
            formation={selectedLocal.formation}
            starters={selectedLocal.finalStarters}
            bench={selectedLocal.finalBench}
            chemistry={chem}
            managerTraitId={selectedLocal.managerTraitId}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Sub-tabs: Global Weekly TOP 30 vs Local Dynasty Archive */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#0b1018] p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('global')}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
              subTab === 'global'
                ? 'bg-slate-800 text-amber-200 border border-amber-400/50'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
            글로벌 주간 왕조 TOP {GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('local')}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
              subTab === 'local'
                ? 'bg-slate-800 text-emerald-200 border border-emerald-400/50'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Crown className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
            내 왕조 아카이브 ({localArchive.length})
          </button>
        </div>

        {subTab === 'global' && (
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span>
              KST 주간 리셋 ({weekStartKey || '월'} ~ {weekEndKey || '일'}) · 단판 랭킹 완전 분리
            </span>
            <InfoHelpButton
              title="글로벌 주간 왕조 랭킹 (TOP 30)"
              align="right"
              guideTab="legacy"
              items={[
                '3시즌 왕조를 완주한 커리어 전용 랭킹이며, 기존 단일 시즌(시즌 1) 랭킹과 완전히 분리됩니다.',
                `매주 월요일 00:00(KST) 주간 리셋 · 상위 TOP ${GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}까지 실시간 등록됩니다.`,
                '시즌 1부터 5대 리그 드래프트 풀을 모두 선택한 커리어만 등록 가능하며, 랭킹 팀을 클릭해 시즌 3 피치 열람 및 1대1 드림 매치에 도전할 수 있습니다.',
              ]}
            />
            <button
              type="button"
              onClick={loadRankings}
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white cursor-pointer"
              title="새로고침"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {subTab === 'global' ? (
        loading ? (
          <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-8 text-center text-xs text-slate-400">
            글로벌 주간 왕조 랭킹을 불러오는 중...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-6 text-center text-xs text-slate-400 space-y-1">
            <div>{error}</div>
            <div className="text-[11px] text-slate-500">
              3시즌 왕조를 완주하면 내 왕조 아카이브에 자동 보관됩니다.
            </div>
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-8 text-center text-xs text-slate-400">
            이번 주 아직 등록된 3시즌 왕조 기록이 없습니다. 첫 번째 왕조의 주인공이 되어 보세요!
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map((entry) => (
              <div
                key={entry.id}
                onClick={() => setSelectedGlobal(entry)}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-[#0b1018] hover:border-amber-400/45 px-3.5 py-2.5 cursor-pointer transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/20 border border-amber-400/45 text-xs font-black text-amber-200 shrink-0">
                    {entry.rank}
                  </span>
                  <div className="hidden sm:block shrink-0">
                    <PixelManagerAvatar
                      avatar={entry.managerAvatar}
                      clubPrimaryColor={entry.clubProfile.primaryColor}
                      clubSecondaryColor={entry.clubProfile.secondaryColor}
                      size={28}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                        {entry.clubName}
                      </span>
                      <span className="rounded bg-amber-400/20 px-1.5 py-px text-[10px] font-black text-amber-200">
                        {entry.grade}
                      </span>
                      {entry.hasLeagueThreepeat && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-px text-[9.5px] font-extrabold text-emerald-200">
                          리그 3연패
                        </span>
                      )}
                      {entry.hasUclThreepeat && (
                        <span className="rounded bg-violet-500/20 px-1.5 py-px text-[9.5px] font-extrabold text-violet-200">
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
                <div className="text-right tabular-nums shrink-0">
                  <div className="font-display text-base sm:text-lg font-black text-amber-300">
                    {entry.dynastyScore.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    S3 OVR {entry.teamAvgOvr.toFixed(1)} · 클릭해 피치 열람
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : localArchive.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-8 text-center text-xs text-slate-400">
          아직 완주한 3시즌 왕조 기록이 없습니다. 시즌 1 종료 후 [다음 시즌 왕조 이어가기]로 3시즌 왕조에 도전해 보세요!
        </div>
      ) : (
        <div className="space-y-2">
          {localArchive.map((d) => (
            <div
              key={d.dynastyRunId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b1018] hover:border-emerald-400/45 px-3.5 py-2.5 transition"
            >
              <button
                type="button"
                onClick={() => setSelectedLocal(d)}
                className="flex-1 flex items-center justify-between gap-2 text-left cursor-pointer min-w-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-amber-400/20 px-1.5 py-px text-[10px] font-black text-amber-200">
                      {d.dynastyScore.grade}
                    </span>
                    <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                      {d.userClub.name}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      ({d.leagueKoreanName})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    3시즌 {d.totalTrophies}관왕 (리그 {d.leagueTitles} · 컵 {d.cupTitles} · UCL {d.uclTitles}) · 각성 {d.awakenedCount}명
                  </div>
                </div>
                <div className="font-display text-lg font-black text-amber-300 tabular-nums shrink-0">
                  {d.dynastyScore.totalScore.toLocaleString()}
                </div>
              </button>
              <button
                type="button"
                onClick={() => removeDynastyArchiveEntry(d.dynastyRunId)}
                className="rounded-lg border border-slate-800 p-1.5 text-slate-500 hover:border-rose-500/45 hover:text-rose-300 cursor-pointer shrink-0"
                title="아카이브 삭제"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
