import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Star,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import {
  getStoryScenarioMeta,
  loadStoryScenarioBundle,
} from '../../data/story/storyRegistry';
import { useGame } from '../../store/GameContext';

export function StorySummaryCard() {
  const {
    state,
    storyChecklist,
    storyLastNewBest,
    storyCodex,
    enterStorySetup,
    openStoryHub,
  } = useGame();
  // v12.61: leaving the season summary for a replay takes a second tap
  const [confirmReplay, setConfirmReplay] = useState(false);

  if (!state.storyMode || !state.season || !storyChecklist) return null;

  const meta = getStoryScenarioMeta(state.storyMode.scenarioId);
  const isFinalized =
    !state.storyMode.hasUcl || Boolean(state.season.ucl?.completed);
  const prevBest = storyCodex.records[state.storyMode.scenarioId]?.bestStars ?? 0;

  const handleReplay = async () => {
    const bundle = await loadStoryScenarioBundle(meta.id);
    enterStorySetup(bundle);
  };

  return (
    <section
      id="story-summary-card"
      className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="hud-eyebrow font-mono text-amber-300/80 whitespace-nowrap">
              STORY {meta.seasonLabel} 결산
            </span>
            {isFinalized && storyLastNewBest && storyChecklist.starsEarned > 0 && (
              <span className="hud-chip border-emerald-400/50 bg-emerald-500/15 text-emerald-200">
                NEW BEST!
              </span>
            )}
            <span className="hud-chip font-semibold text-slate-400">
              일일 랭킹 미제출 · 별 도감 전용
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white break-keep">
            {meta.clubName} — 《{meta.title}》
          </h2>
          <p className="text-xs leading-relaxed text-slate-400 break-keep">
            {isFinalized
              ? storyChecklist.isAllClear
                ? '모든 역사적 미션을 완벽히 정복했습니다! (★★★ ALL CLEAR)'
                : `이번 시즌 ${storyChecklist.starsEarned}개의 별을 획득했습니다. (최고 기록: ★ ${Math.max(prevBest, storyChecklist.starsEarned)}/3)`
              : `${meta.uclLabel ?? 'UCL 16강'} 토너먼트가 남아 있습니다. 아래 버튼으로 챔피언스리그 16강에 도전해 남은 별을 노려보세요!`}
          </p>
        </div>

        {/* Big 3-Star Display */}
        <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-canvas px-3.5 py-2 sm:px-4 sm:py-2.5 shrink-0">
          {([1, 2, 3] as const).map((idx) => {
            const achieved =
              storyChecklist.items.find((it) => it.starIndex === idx)?.status === 'achieved';
            return (
              <Star
                key={idx}
                className={`h-7 w-7 ${
                  achieved
                    ? 'star-reveal fill-amber-400 text-amber-300'
                    : 'text-slate-700'
                }`}
                style={achieved ? { animationDelay: `${(idx - 1) * 140}ms` } : undefined}
              />
            );
          })}
        </div>
      </div>

      {/* 3 Checklist Results */}
      <div className="stagger-in grid grid-cols-1 divide-y divide-line border-y border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {storyChecklist.items.map((item) => {
          const isOk = item.status === 'achieved';
          const isFail = item.status === 'failed';
          return (
            <div
              key={item.id}
              className={`min-w-0 space-y-1 py-2.5 sm:px-3.5 sm:first:pl-0 sm:last:pr-0 ${
                isOk
                  ? 'opacity-100'
                  : isFail
                    ? 'opacity-70'
                    : 'opacity-90'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="min-w-0 truncate text-xs font-extrabold text-white">
                  ★{item.starIndex} {item.shortLabel}
                </span>
                {isOk ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : isFail ? (
                  <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
                ) : (
                  <Star className="h-4 w-4 text-amber-400/60 shrink-0" />
                )}
              </div>
              <div className="font-mono text-[11px] font-semibold text-slate-300 tabular-nums break-keep">
                {item.progressText}
              </div>
              <div className="text-[10px] text-slate-400 break-keep">{item.detail}</div>
            </div>
          );
        })}
      </div>

      {/* Story Mode Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            if (!confirmReplay) {
              setConfirmReplay(true);
              return;
            }
            setConfirmReplay(false);
            void handleReplay();
          }}
          onBlur={() => setConfirmReplay(false)}
          className="btn-ghost border-amber-400/50 bg-raised hover:bg-hover px-4 py-2 text-xs text-amber-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {confirmReplay ? '한 번 더 눌러 재도전' : '이 시나리오 재도전'}
        </button>
        {/* v12.77 once the run is final this is the one way forward (the UCL button leads before that) */}
        <button
          id="story-summary-next-btn"
          type="button"
          onClick={openStoryHub}
          className={isFinalized ? 'btn-primary min-h-9 px-4 py-2 text-xs' : 'btn-ghost px-4 py-2 text-xs'}
        >
          {isFinalized ? (
            <>
              다음 시나리오
              <ArrowRight className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              <ArrowLeft className="h-3.5 w-3.5" />
              스토리 허브로
            </>
          )}
        </button>
      </div>
    </section>
  );
}
