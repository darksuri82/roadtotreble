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
    <div className="modal-backdrop fixed inset-0 z-[73] flex items-center justify-center bg-slate-950/88 p-3 sm:p-4">
      <div className="modal-panel relative flex w-full max-w-md max-h-[90dvh] flex-col rounded-2xl border border-violet-400/40 bg-[#0b1018] shadow-2xl overflow-hidden">
        {/* Crisp 360x72 Pixel Premonition Banner */}
        <div className="relative h-[86px] shrink-0 overflow-hidden border-b border-slate-800 bg-[#080d16]">
          <svg
            viewBox="0 0 360 72"
            preserveAspectRatio="xMidYMid slice"
            shapeRendering="crispEdges"
            className="pixel-crisp h-full w-full"
            aria-hidden="true"
          >
            <rect x="0" y="0" width="360" height="24" fill="#090c1c" />
            <rect x="0" y="24" width="360" height="24" fill="#131630" />
            <rect x="0" y="48" width="360" height="24" fill="#0d1624" />
            {Array.from({ length: 90 }, (_, i) => (
              <g key={`ap-d-${i}`}>
                <rect x={i * 4} y={23} width={2} height={1} fill="#131630" />
                <rect x={i * 4 + 2} y={24} width={2} height={1} fill="#090c1c" />
              </g>
            ))}
            <g shapeRendering="auto">
              <polygon points="74,0 96,0 166,72 112,72" fill="#8b5cf6" opacity="0.11" />
              <polygon points="264,0 286,0 248,72 194,72" fill="#22d3ee" opacity="0.1" />
            </g>
            {[34, 84, 138, 196, 248, 304].map((sx, idx) => (
              <rect
                key={`aps-${sx}`}
                x={sx}
                y={10 + (idx % 3) * 11}
                width="2"
                height="2"
                fill={idx % 2 === 0 ? '#67e8f9' : '#c084fc'}
                opacity="0.72"
              />
            ))}
            <rect x="0" y="47" width="360" height="1" fill="#38bdf8" opacity="0.4" />
          </svg>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1018] via-[#0b1018]/35 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-slate-950/85 text-cyan-300">
                <Zap className="w-4.5 h-4.5 fill-cyan-300/25" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded-md border border-violet-400/45 bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-black text-cyan-200 whitespace-nowrap">
                    잠재력 꿈틀 · 각성 임박
                  </span>
                  <span className="text-[10.5px] font-semibold text-slate-300 whitespace-nowrap">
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
              className="rounded-lg border border-slate-700/80 bg-slate-950/80 p-1.5 text-slate-400 hover:text-white transition cursor-pointer shrink-0"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3.5">
          {/* Clean Hero Summary Card */}
          <div className="rounded-xl border border-violet-400/25 bg-[#101622] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm sm:text-[15px] font-black text-white leading-snug break-keep">
                  {alert.playerName}의 잠재력이 꿈틀대고 있습니다
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-black text-violet-200 whitespace-nowrap">
                    {alert.mainPosition}
                  </span>
                  <span className="tabular-nums font-extrabold text-slate-200 whitespace-nowrap">
                    현재 OVR {alert.ovr}
                  </span>
                  <ArrowRight className="w-3 h-3 text-cyan-300 shrink-0" />
                  <span className="rounded-md border border-cyan-400/40 bg-cyan-500/12 px-1.5 py-0.5 text-[10.5px] font-black text-cyan-200 tabular-nums whitespace-nowrap">
                    각성 예상 {alert.expectedGainText}
                  </span>
                </div>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-violet-500/12 text-cyan-200">
                <Sparkles className="w-4.5 h-4.5" />
              </div>
            </div>
          </div>

          {/* 3-Stage Awakening Arc Strip */}
          <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-bold">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-emerald-300 whitespace-nowrap">
              1. 훈련 축적 ✓
            </div>
            <div className="rounded-lg border border-violet-400/45 bg-violet-500/15 px-2 py-1.5 text-cyan-200 whitespace-nowrap">
              2. 잠재력 꿈틀 ⚡
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0e1521] px-2 py-1.5 text-slate-500 whitespace-nowrap">
              3. 각성 폭발
            </div>
          </div>

          {/* Decisive Trigger Hint */}
          <div className="rounded-xl border border-slate-800 bg-[#0e1521] px-3.5 py-2.5 space-y-1">
            <div className="text-[10px] font-extrabold tracking-wide text-cyan-300">
              최종 각성 폭발 조건
            </div>
            <p className="text-xs font-semibold text-slate-200 leading-relaxed break-keep">
              {alert.hintText}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-end border-t border-slate-800 bg-[#0e1521] px-4 py-3">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 transition whitespace-nowrap cursor-pointer"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
