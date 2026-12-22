import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coins,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  ShieldAlert,
  Star,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  loadStoryScenarioBundle,
  STORY_SCENARIOS,
} from '../../data/story/storyRegistry';
import {
  getStoryCollectedStarIndexes,
  getTotalStoryStars,
  readStoryActiveSaveMeta,
} from '../../engine/storyModeEngine';
import {
  computeStoryCompletionRates,
  fetchStoryGlobalStats,
  type StoryScenarioGlobalStats,
} from '../../services/storyStatsService';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { useGame } from '../../store/GameContext';
import type {
  StoryScenarioDataBundle,
  StoryScenarioId,
  StoryScenarioMeta,
} from '../../types/storyMode';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { StoryIntroModal } from './StoryIntroModal';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { formatManagerTitle } from '../../utils/managerTitle';

// v12.72.0: 허브 카드는 연대순(03-04 → 23-24)으로 놓는다.
const STORY_SCENARIOS_CHRONOLOGICAL: readonly StoryScenarioMeta[] = [...STORY_SCENARIOS].sort(
  (a, b) => Number.parseInt(a.seasonLabel, 10) - Number.parseInt(b.seasonLabel, 10),
);

export function StoryModeHub() {
  const {
    storyCodex,
    activeStorySaveAvailable,
    enterStorySetup,
    resumeStorySave,
    abandonStorySave,
    exitStoryToTitle,
  } = useGame();

  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  // v12.77 which scenario the saved run is, and whether it already ended (read once, a few bytes)
  const [activeMeta] = useState(() => readStoryActiveSaveMeta());
  const unfinishedRun = activeStorySaveAvailable && !activeMeta?.finished;
  // v12.77 a new scenario over an unfinished run asks once on the card itself
  const [confirmOverwriteId, setConfirmOverwriteId] = useState<string | null>(null);
  useEffect(() => {
    if (!confirmOverwriteId) return;
    const t = window.setTimeout(() => setConfirmOverwriteId(null), 3200);
    return () => window.clearTimeout(t);
  }, [confirmOverwriteId]);
  // the card whose season file did not arrive: it says so and offers the retry itself
  const [failedId, setFailedId] = useState<string | null>(null);
  const [introState, setIntroState] = useState<{
    meta: StoryScenarioMeta;
    bundle: StoryScenarioDataBundle;
  } | null>(null);
  const [globalStats, setGlobalStats] = useState<{
    byScenario: Partial<Record<StoryScenarioId, StoryScenarioGlobalStats>>;
    totalStarted: number;
    totalStar3: number;
  } | null>(null);
  // without a server there is nothing to wait for and nothing to retry
  const [statsStatus, setStatsStatus] = useState<'off' | 'loading' | 'ready' | 'failed'>(
    isSupabaseConfigured ? 'loading' : 'off',
  );
  const [statsAttempt, setStatsAttempt] = useState(0);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    void fetchStoryGlobalStats().then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setStatsStatus('failed');
        return;
      }
      setGlobalStats({
        byScenario: res.statsByScenario,
        totalStarted: res.totalStarted,
        totalStar3: res.totalStar3,
      });
      setStatsStatus('ready');
    });
    return () => {
      cancelled = true;
    };
  }, [statsAttempt]);

  const totalStars = getTotalStoryStars(storyCodex);
  const maxStars = STORY_SCENARIOS.length * 3;

  const handleSelectScenario = async (meta: StoryScenarioMeta) => {
    if (!meta.isPlayable || loadingId) return;
    // a retry after a failed load was already confirmed once
    if (unfinishedRun && confirmOverwriteId !== meta.id && failedId !== meta.id) {
      setConfirmOverwriteId(meta.id);
      return;
    }
    setConfirmOverwriteId(null);
    setFailedId(null);
    setLoadingId(meta.id);
    try {
      const bundle = await loadStoryScenarioBundle(meta.id);
      setIntroState({ meta, bundle });
    } catch (err) {
      console.warn('[RoadToTreble] story season file did not load', err);
      setFailedId(meta.id);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-5xl px-3 py-4 sm:px-5 sm:py-6 space-y-4">
        {/* Header Bar */}
        <section className="rounded-lg border border-line bg-panel p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={exitStoryToTitle}
                  className="btn-ghost h-9 gap-1 px-2.5 text-xs text-slate-300 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  타이틀
                </button>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight break-keep">
                스토리 모드
              </h1>
              <p
                className="max-w-2xl text-xs sm:text-[13px] leading-relaxed text-slate-400"
                style={{ wordBreak: 'keep-all' }}
              >
                그 시절 선수단으로 한 시즌을 치릅니다. 시나리오마다 목표가 셋이고, 하나를 이루면 별이 하나 남습니다.
              </p>
            </div>

            <div className="flex items-stretch divide-x divide-line rounded-lg border border-line bg-canvas">
              {(statsStatus === 'loading' || statsStatus === 'failed') && (
                <div className="flex shrink-0 items-center px-3 py-2">
                  <div className="leading-tight">
                    <div className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                      누적 도전
                    </div>
                    {statsStatus === 'loading' ? (
                      <div className="skeleton-in" role="status" aria-label="누적 도전 불러오는 중">
                        <span className="skeleton-line my-1 block h-3.5 w-20" />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setStatsStatus('loading');
                          setStatsAttempt((n) => n + 1);
                        }}
                        className="-my-1 inline-flex min-h-9 items-center gap-1 text-[11px] font-bold text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        다시 불러오기
                      </button>
                    )}
                  </div>
                </div>
              )}

              {globalStats && globalStats.totalStarted > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 shrink-0">
                  <div className="leading-tight">
                    <div className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                      누적 도전
                    </div>
                    <div className="font-mono text-sm font-extrabold text-slate-100 tabular-nums whitespace-nowrap">
                      {globalStats.totalStarted.toLocaleString()}회
                      {globalStats.totalStar3 > 0 && (
                        <span className="ml-1.5 text-[10.5px] font-bold text-amber-300">
                          ★★★ {globalStats.totalStar3.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5 px-3.5 py-2 shrink-0">
                <Star className="h-5 w-5 fill-amber-400 text-amber-300 shrink-0" />
                <div className="leading-tight">
                  <div className="text-[10px] font-bold text-amber-300/90 whitespace-nowrap">
                    수집한 별
                  </div>
                  <div className="font-display text-lg font-extrabold text-white tabular-nums whitespace-nowrap">
                    {totalStars} <span className="text-xs text-slate-400">/ {maxStars}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Resume Active Story Save Banner */}
          {activeStorySaveAvailable && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
              <div className="flex min-w-0 items-center gap-2 text-xs font-bold text-emerald-200">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${activeMeta?.finished ? 'bg-amber-400' : 'bg-emerald-400'}`}
                />
                <span className={`break-keep ${activeMeta?.finished ? 'text-amber-200' : ''}`}>
                  {activeMeta
                    ? `${activeMeta.finished ? '완료한 시즌' : '진행 중'} · ${activeMeta.seasonLabel} ${activeMeta.title}`
                    : '진행 중인 시즌이 있습니다'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  id="story-resume-save-btn"
                  type="button"
                  onClick={() => resumeStorySave()}
                  className="btn-primary h-9 px-3.5 text-xs"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {activeMeta?.finished ? '결과 보기' : '이어하기'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmAbandon) {
                      setConfirmAbandon(true);
                      return;
                    }
                    setConfirmAbandon(false);
                    abandonStorySave();
                  }}
                  onBlur={() => setConfirmAbandon(false)}
                  className={`btn-ghost h-9 gap-1 border-rose-500/40 px-2.5 text-[11px] text-rose-300 hover:text-rose-200 ${
                    confirmAbandon ? 'bg-rose-500/15' : ''
                  }`}
                  title="이 시즌만 지웁니다. 모은 별은 남습니다."
                >
                  <Trash2 className="h-3 w-3" />
                  {confirmAbandon ? '한 번 더 눌러 삭제' : '삭제'}
                </button>
              </div>
            </div>
          )}

        </section>

        {/* 7 Scenario Cards (chronological) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          {STORY_SCENARIOS_CHRONOLOGICAL.map((meta) => {
            const rec = storyCodex.records[meta.id];
            const collectedStars = getStoryCollectedStarIndexes(rec, meta.checklist);
            const achievedIds = new Set(rec?.achievedChecklistIds ?? []);
            const isLoading = loadingId === meta.id;

            return (
              <article
                key={meta.id}
                className={`flex min-w-0 flex-col justify-between rounded-lg border p-3.5 sm:p-4 transition-colors duration-150 ${
                  meta.isPlayable
                    ? 'border-line bg-panel hover:border-line-strong'
                    : 'border-line bg-canvas/85 opacity-80'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Row: Club + Stars */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="shrink-0">
                        <JerseySvg
                          primaryColor={meta.clubProfile.primaryColor}
                          secondaryColor={meta.clubProfile.secondaryColor}
                          pattern={meta.clubProfile.pattern}
                          label={meta.clubShortName}
                          size={40}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="hud-eyebrow font-mono text-amber-300/80 whitespace-nowrap">
                            {meta.seasonLabel}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 break-keep leading-snug">
                            {meta.leagueLabel} · {meta.cupLabel}
                            {meta.hasUcl && meta.uclLabel ? ` · ${meta.uclLabel}` : ''}
                          </span>
                        </div>
                        <h2 className="mt-1 text-base font-extrabold leading-tight text-white break-keep">
                          {meta.clubName}
                        </h2>
                        <p className="mt-0.5 text-xs font-semibold leading-snug text-amber-200/90 break-keep">
                          《{meta.title}》
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <div className="flex items-center gap-0.5">
                        {([1, 2, 3] as const).map((idx) => (
                          <Star
                            key={idx}
                            className={`h-4 w-4 ${
                              collectedStars.has(idx)
                                ? 'fill-amber-400 text-amber-300'
                                : 'text-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                      <span
                        className={`rounded border px-1.5 py-px text-[10px] font-bold leading-[1.4] whitespace-nowrap ${
                          meta.difficulty === '극한'
                            ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                            : meta.difficulty === '어려움'
                              ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                              : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        }`}
                        title={`난이도 ${meta.difficulty} (도전 < 어려움 < 극한)`}
                      >
                        <span aria-hidden className="mr-1 tracking-[-0.1em]">
                          {meta.difficulty === '극한' ? '●●●' : meta.difficulty === '어려움' ? '●●○' : '●○○'}
                        </span>
                        난이도 {meta.difficulty}
                      </span>
                    </div>
                  </div>

                  {/* Manager & Transfer Rule / Era Cash */}
                  <div className="rounded-md bg-canvas px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <PixelManagerAvatar
                          avatar={meta.managerAvatar}
                          clubPrimaryColor={meta.clubProfile.primaryColor}
                          clubSecondaryColor={meta.clubProfile.secondaryColor}
                          size={18}
                        />
                        <span className="font-bold text-slate-200 truncate">
                          {formatManagerTitle(meta.managerName)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-300 tabular-nums whitespace-nowrap shrink-0">
                        <Coins className="h-3 w-3 text-emerald-300" />
                        €{meta.cashBudgetM}M
                      </span>
                    </div>
                    {/* v12.88 one row instead of the same long paragraph on all 7 cards (budget is shown above) */}
                    <div className="flex items-center gap-1.5">
                      <ShieldAlert className="h-3 w-3 shrink-0 text-amber-400/80" />
                      <span className="min-w-0 text-[11px] font-semibold leading-snug text-slate-300 break-keep">
                        {meta.transferRuleLabel
                          .split(' · ')
                          .filter((part) => !part.startsWith('€'))
                          .join(' · ')}
                      </span>
                      <InfoHelpButton
                        title="이적 규칙"
                        size="xs"
                        items={[meta.transferRuleReason]}
                      />
                    </div>
                  </div>

                  {/* 3-Star Checklist */}
                  <ul className="divide-y divide-line">
                    {meta.checklist.map((item) => {
                      const done = achievedIds.has(item.id);
                      return (
                        <li
                          key={item.id}
                          className={`flex items-start gap-1.5 py-1.5 text-[11px] leading-snug ${
                            done
                              ? 'text-emerald-200'
                              : 'text-slate-400'
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" />
                          )}
                          <span className="min-w-0" style={{ wordBreak: 'keep-all' }}>
                            <strong className={done ? 'text-amber-300' : 'text-slate-200'}>★{item.starIndex}</strong>{' '}
                            {item.detail}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {failedId === meta.id && (
                  <p role="alert" className="mt-3 text-[11px] font-semibold leading-snug text-rose-300 break-keep">
                    시즌 자료를 불러오지 못했습니다. 계속 안 되면 새로고침해 주세요.
                  </p>
                )}

                {/* Card Footer CTA */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <div className="min-w-0 flex-1 space-y-0.5 text-[10.5px] text-slate-400">
                    <div className="truncate">
                      {rec?.bestSummaryText ? (
                        <span className="inline-flex items-center gap-1 text-amber-200/90">
                          <Trophy className="h-3 w-3 text-amber-400 shrink-0" />
                          최고: {rec.bestSummaryText}
                        </span>
                      ) : (
                        <span>아직 기록 없음</span>
                      )}
                    </div>
                    {(() => {
                      const rates = computeStoryCompletionRates(
                        globalStats?.byScenario[meta.id],
                      );
                      if (rates.startedCount <= 0 && rates.completedCount <= 0) return null;
                      return (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                          {rates.startedCount > 0 && (
                            <span className="text-sky-300/90">
                              도전 {rates.startedCount.toLocaleString()}
                            </span>
                          )}
                          {rates.completedCount > 0 && (
                            <>
                              <span>완주 {rates.completedCount.toLocaleString()}</span>
                              {rates.star3RatePct !== null && (
                                <span className="text-amber-300/90">
                                  ★★★ {rates.star3RatePct}%
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {meta.isPlayable ? (
                    <button
                      id={`story-card-start-${meta.id}`}
                      type="button"
                      disabled={Boolean(loadingId)}
                      onClick={() => handleSelectScenario(meta)}
                      className={`btn-ghost min-h-9 px-3.5 py-2 text-xs shrink-0 ${
                        confirmOverwriteId === meta.id
                          ? 'border-amber-400/60 bg-amber-500/10 text-amber-200'
                          : 'bg-raised enabled:hover:bg-hover border-emerald-500/50 text-emerald-200'
                      }`}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          불러오는 중
                        </>
                      ) : failedId === meta.id ? (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" />
                          다시 시도
                        </>
                      ) : confirmOverwriteId === meta.id ? (
                        <span className="whitespace-nowrap">한 번 더 눌러 새로 시작</span>
                      ) : (
                        <>
                          <span>
                            {unfinishedRun && activeMeta?.scenarioId === meta.id ? '처음부터' : '스토리 시작'}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[11px] font-bold text-slate-500 whitespace-nowrap shrink-0">
                      <Lock className="h-3 w-3" />
                      준비 중
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {introState && (
        <StoryIntroModal
          meta={introState.meta}
          onClose={() => setIntroState(null)}
          onProceed={() => {
            const bundle = introState.bundle;
            setIntroState(null);
            enterStorySetup(bundle);
          }}
        />
      )}
    </>
  );
}
