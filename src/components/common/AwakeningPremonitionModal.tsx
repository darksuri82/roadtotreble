import { ArrowRight, Sparkles, X, Zap } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { AwakeningPremonitionAlertItem } from '../../types/game';

interface AwakeningPremonitionModalProps {
  alert: AwakeningPremonitionAlertItem;
  onDismiss: () => void;
}

const COMP_LABELS = {
  league: '리그',
  cup: '자국 컵',
  ucl: 'UCL',
} as const;

export function AwakeningPremonitionModal({
  alert,
  onDismiss,
}: AwakeningPremonitionModalProps) {
  useBodyScrollLock(true);

  return (
    <div className="modal-backdrop fixed inset-0 z-[73] flex items-center justify-center bg-slate-950/85 p-3 sm:p-4">
      <div className="modal-panel relative flex w-full max-w-md max-h-[90dvh] flex-col rounded-2xl border border-violet-400/60 bg-[#0b0d18] shadow-[0_0_52px_-10px_rgba(139,92,246,0.68),0_0_28px_-8px_rgba(34,211,238,0.45)] overflow-hidden">
        {/* Top Luminous Prism Accent Line */}
        <div
          className="h-1 w-full shrink-0 bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-400"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-violet-400/20 bg-gradient-to-r from-[#1c1033] via-[#121428] to-[#0c1f2e] px-4 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-300/45 bg-gradient-to-br from-violet-500/25 via-fuchsia-500/20 to-cyan-400/25 text-cyan-200 shadow-[0_0_16px_-3px_rgba(56,189,248,0.6)]">
              <Zap className="w-4.5 h-4.5 fill-cyan-300/30" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded-md border border-violet-300/45 bg-gradient-to-r from-violet-500/25 to-cyan-500/25 px-1.5 py-0.5 text-[10px] font-black text-cyan-100 whitespace-nowrap">
                  ⚡ 잠재력 꿈틀 · 각성 임박
                </span>
                <span className="text-[10.5px] font-semibold text-violet-200/75 whitespace-nowrap">
                  {COMP_LABELS[alert.competition]} {alert.round}R
                </span>
              </div>
              <h3 className="text-base font-black text-white truncate mt-0.5">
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
          {/* Hero Electric Prism Card */}
          <div className="card-premonition-aura relative overflow-hidden rounded-xl p-4">
            <div
              className="legend-shimmer-bar pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-cyan-300/18 to-transparent"
              aria-hidden="true"
            />
            <div className="relative flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="bg-gradient-to-r from-violet-200 via-white to-cyan-200 bg-clip-text text-sm sm:text-[15px] font-black text-transparent leading-snug break-keep">
                  {alert.playerName}의 잠재력이 꿈틀대고 있습니다
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="rounded-md border border-violet-300/35 bg-violet-950/75 px-2 py-0.5 text-[10px] font-black text-violet-100 whitespace-nowrap">
                    {alert.mainPosition}
                  </span>
                  <span className="tabular-nums font-extrabold text-slate-200 whitespace-nowrap">
                    현재 OVR {alert.ovr}
                  </span>
                  <ArrowRight className="w-3 h-3 text-cyan-300 shrink-0" />
                  <span className="rounded-md border border-cyan-300/45 bg-cyan-500/20 px-1.5 py-0.5 text-[10.5px] font-black text-cyan-200 tabular-nums whitespace-nowrap">
                    각성 예상 {alert.expectedGainText}
                  </span>
                </div>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/40 bg-gradient-to-br from-violet-600/35 via-fuchsia-500/25 to-cyan-500/35 text-cyan-200 shadow-[0_0_20px_-2px_rgba(168,85,247,0.65)]">
                <Sparkles className="w-5 h-5 animate-pulse" />
              </div>
            </div>
          </div>

          {/* 3-Stage Awakening Arc Strip */}
          <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-bold">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-emerald-300 whitespace-nowrap">
              1. 훈련 축적 ✓
            </div>
            <div className="rounded-lg border border-violet-400/60 bg-gradient-to-r from-violet-500/25 to-cyan-500/20 px-2 py-1.5 text-cyan-100 shadow-[0_0_12px_-3px_rgba(139,92,246,0.6)] whitespace-nowrap">
              2. 잠재력 꿈틀 ⚡
            </div>
            <div className="rounded-lg border border-slate-700/80 bg-slate-900/70 px-2 py-1.5 text-slate-400 whitespace-nowrap">
              3. 각성 폭발 🔥
            </div>
          </div>

          {/* Decisive Trigger Hint */}
          <div className="rounded-xl border border-cyan-400/25 bg-[#0c1322] px-3.5 py-2.5 space-y-1">
            <div className="text-[10px] font-extrabold tracking-wide text-cyan-300">
              최종 각성 폭발 조건
            </div>
            <p className="text-xs font-semibold text-slate-200 leading-relaxed break-keep">
              {alert.hintText}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-end border-t border-violet-400/20 bg-[#090b14] px-4 py-3">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400 px-5 py-2 text-xs font-black text-white shadow-[0_0_18px_-4px_rgba(168,85,247,0.75)] hover:brightness-110 transition whitespace-nowrap cursor-pointer"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
