import { ArrowRight, Flame, Sparkles, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { AwakeningAlertItem } from '../../types/game';

interface AwakeningCelebrationModalProps {
  alert: AwakeningAlertItem;
  onDismiss: () => void;
}

const COMP_LABELS = {
  league: '리그',
  cup: '자국 컵',
  ucl: 'UCL',
} as const;

export function AwakeningCelebrationModal({
  alert,
  onDismiss,
}: AwakeningCelebrationModalProps) {
  useBodyScrollLock(true);
  const isJackpot = alert.ovrGain >= 9;

  return (
    <div className="modal-backdrop fixed inset-0 z-[74] flex items-center justify-center bg-slate-950/88 p-3 sm:p-4">
      <div className="modal-panel relative flex w-full max-w-md max-h-[90dvh] flex-col rounded-2xl border border-rose-400/75 bg-[#0c080d] shadow-[0_0_68px_-8px_rgba(225,29,72,0.78),0_0_36px_-6px_rgba(249,115,22,0.52)] overflow-hidden">
        {/* Top Molten Crimson-Ember Accent Line */}
        <div
          className="h-1.5 w-full shrink-0 bg-gradient-to-r from-red-600 via-rose-400 to-amber-400 shadow-[0_2px_16px_rgba(244,63,94,0.75)]"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="relative flex shrink-0 items-center justify-between gap-3 border-b border-rose-400/25 bg-gradient-to-r from-[#2c0d15] via-[#180c13] to-[#26110b] px-4 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-300/55 bg-gradient-to-br from-red-600/35 via-rose-500/30 to-amber-400/30 text-amber-200 shadow-[0_0_22px_-2px_rgba(249,115,22,0.75)]">
              <Flame className="w-5 h-5 fill-orange-400/45 text-amber-200" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md border border-rose-300/55 bg-gradient-to-r from-red-600/35 via-rose-500/30 to-orange-500/30 px-2 py-0.5 text-[10px] font-black text-amber-100 shadow-[0_0_12px_-3px_rgba(244,63,94,0.7)] whitespace-nowrap">
                  🔥 포텐 폭발 · 영구 각성
                </span>
                {isJackpot && (
                  <span className="rounded-md border border-amber-300/65 bg-amber-500/25 px-1.5 py-0.5 text-[9.5px] font-black text-amber-200 whitespace-nowrap">
                    초대박 +{alert.ovrGain}
                  </span>
                )}
                <span className="text-[10.5px] font-semibold text-rose-200/75 whitespace-nowrap">
                  {COMP_LABELS[alert.competition]} {alert.round}R
                </span>
              </div>
              <h3 className="bg-gradient-to-r from-white via-rose-100 to-amber-200 bg-clip-text text-base sm:text-lg font-black text-transparent truncate mt-0.5">
                {alert.playerName}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white transition cursor-pointer shrink-0"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3.5">
          {/* Hero Molten OVR Breakthrough Card */}
          <div className="card-awakened-hero relative overflow-hidden rounded-xl p-4">
            {/* Animated Molten Light Sweep */}
            <div
              className="legend-shimmer-bar pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-amber-200/20 to-transparent"
              aria-hidden="true"
            />
            {/* Crisp Subtle Rising Ember Sparks */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              <span className="ember-spark-rise absolute bottom-2 left-[14%] h-1 w-1 rounded-full bg-amber-300/80" />
              <span
                className="ember-spark-rise absolute bottom-3 left-[44%] h-1.5 w-1.5 rounded-full bg-rose-400/75"
                style={{ animationDelay: '0.7s' }}
              />
              <span
                className="ember-spark-rise absolute bottom-2 right-[26%] h-1 w-1 rounded-full bg-orange-300/85"
                style={{ animationDelay: '1.3s' }}
              />
              <span
                className="ember-spark-rise absolute bottom-4 right-[10%] h-1.5 w-1.5 rounded-full bg-amber-200/75"
                style={{ animationDelay: '1.9s' }}
              />
            </div>

            <div className="relative space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="bg-gradient-to-r from-rose-200 via-white to-amber-200 bg-clip-text text-xs sm:text-[13.5px] font-black text-transparent leading-snug break-keep">
                  {isJackpot
                    ? `${alert.playerName}, 기적의 한계 돌파!`
                    : `${alert.playerName}, 잠재력 완전 개방!`}
                </div>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orange-300/45 bg-gradient-to-br from-red-600/35 to-amber-500/30 text-amber-200 shadow-[0_0_16px_-2px_rgba(249,115,22,0.7)]">
                  <Sparkles className="w-4 h-4 animate-pulse" />
                </div>
              </div>

              {/* Dramatic OVR Jump Centerpiece */}
              <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-400/25 bg-black/35 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex rounded-md border border-rose-300/45 bg-rose-950/80 px-2 py-0.5 text-[10px] font-black text-rose-100 whitespace-nowrap">
                      {alert.mainPosition ?? alert.position}
                    </span>
                    <span className="text-[10px] font-bold text-orange-200/85 whitespace-nowrap">
                      영구 성장
                    </span>
                  </div>
                  <div className="text-[10.5px] font-semibold text-rose-100/75 mt-1 break-keep">
                    시즌 종료 · 명예의 전당까지 영구 유지
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xl font-black tabular-nums text-slate-400">
                    {alert.originalOvr}
                  </span>
                  <ArrowRight className="w-4 h-4 text-orange-400 shrink-0" />
                  <span className="bg-gradient-to-b from-white via-amber-100 to-orange-300 bg-clip-text text-4xl font-black tabular-nums text-transparent drop-shadow-[0_0_14px_rgba(251,146,60,0.65)]">
                    {alert.newOvr}
                  </span>
                  <span className="rounded-lg border border-amber-300/60 bg-gradient-to-r from-red-600/80 via-rose-500/80 to-orange-500/80 px-2 py-0.5 text-xs font-black tabular-nums text-white shadow-[0_0_14px_-2px_rgba(249,115,22,0.85)] whitespace-nowrap">
                    +{alert.ovrGain}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Stage Awakening Arc Strip (Stage 3 Climax Completed!) */}
          <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-bold">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-emerald-300 whitespace-nowrap">
              1. 훈련 축적 ✓
            </div>
            <div className="rounded-lg border border-violet-400/35 bg-violet-500/10 px-2 py-1.5 text-violet-200 whitespace-nowrap">
              2. 잠재력 꿈틀 ✓
            </div>
            <div className="rounded-lg border border-orange-400/70 bg-gradient-to-r from-red-600/35 via-rose-500/30 to-orange-500/30 px-2 py-1.5 text-amber-100 shadow-[0_0_14px_-3px_rgba(244,63,94,0.75)] whitespace-nowrap">
              3. 각성 폭발 🔥
            </div>
          </div>

          {/* Core Stat Deltas */}
          {alert.statDeltas.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10.5px] font-extrabold text-rose-200/85">
                <span>핵심 세부 능력치 영구 상승</span>
                <span className="text-[10px] font-semibold text-orange-300/80">
                  포지션 특화 성장
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {alert.statDeltas.map((d) => {
                  const delta = d.after - d.before;
                  const pct = Math.min(100, Math.max(20, d.after));
                  return (
                    <div
                      key={d.key}
                      className="rounded-xl border border-rose-500/25 bg-gradient-to-b from-[#1a0f15] to-[#120c11] px-3 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[9.5px] font-extrabold text-rose-300/80 whitespace-nowrap">
                            {d.key}
                          </div>
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {d.label}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-xs font-black text-white">
                            {d.before} →{' '}
                            <span className="text-amber-200">{d.after}</span>
                          </div>
                          <span className="inline-block rounded bg-rose-500/20 border border-rose-400/35 px-1 py-px text-[9.5px] font-black text-orange-300">
                            +{delta}
                          </span>
                        </div>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-900/90">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-red-600 via-rose-500 to-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Narrative Report */}
          <div className="rounded-xl border border-rose-500/25 border-l-2 border-l-orange-400 bg-[#150c12] px-3.5 py-2.5">
            <p className="text-xs font-medium text-rose-50/90 leading-relaxed break-keep">
              {alert.reason ??
                `뛰어난 실전 활약 속에 잠재력이 완전히 만개했습니다! 기본 OVR이 영구적으로 ${alert.originalOvr}에서 ${alert.newOvr}(+${alert.ovrGain})로 성장했습니다.`}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-end border-t border-rose-500/25 bg-[#0a070b] px-4 py-3">
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-500 to-orange-400 px-5 py-2 text-xs font-black text-white shadow-[0_0_24px_-4px_rgba(244,63,94,0.82)] hover:brightness-110 transition whitespace-nowrap cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 fill-amber-200/40" />
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
