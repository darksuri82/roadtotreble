import { ArrowRight, Check, Flame, X, Zap } from 'lucide-react';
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

const PRISM_SPARKS: ReadonlyArray<{
  left: string;
  bottom: string;
  size: string;
  delay: string;
  color: string;
}> = [
  { left: '16%', bottom: '16%', size: 'h-1 w-1', delay: '0s', color: 'bg-cyan-300' },
  { left: '33%', bottom: '12%', size: 'h-1.5 w-1.5', delay: '0.8s', color: 'bg-violet-300' },
  { left: '52%', bottom: '18%', size: 'h-1 w-1', delay: '1.35s', color: 'bg-cyan-200' },
  { left: '70%', bottom: '10%', size: 'h-1.5 w-1.5', delay: '0.45s', color: 'bg-violet-400' },
  { left: '86%', bottom: '16%', size: 'h-1 w-1', delay: '1.1s', color: 'bg-cyan-300' },
];

export function AwakeningPremonitionModal({
  alert,
  onDismiss,
}: AwakeningPremonitionModalProps) {
  useBodyScrollLock(true);

  return (
    <div className="modal-backdrop fixed inset-0 z-[73] flex items-center justify-center p-3 sm:p-4">
      <div className="modal-panel modal-awakening-prism relative flex w-full max-w-md max-h-[90dvh] flex-col overflow-hidden">
        {/* Deep Indigo-Violet x Electric Cyan Prism Hero Stage */}
        <div className="sheen-sweep relative h-[108px] sm:h-[116px] shrink-0 overflow-hidden border-b border-violet-400/30 bg-[#0d1022]">
          <svg
            viewBox="0 0 360 100"
            preserveAspectRatio="xMidYMid slice"
            shapeRendering="crispEdges"
            className="pixel-crisp h-full w-full"
            aria-hidden="true"
          >
            {/* Layered deep indigo-violet twilight sky */}
            <rect x="0" y="0" width="360" height="30" fill="#130d2a" />
            <rect x="0" y="30" width="360" height="34" fill="#111532" />
            <rect x="0" y="64" width="360" height="36" fill="#0b1322" />
            {/* Crisp 1px ordered dither bands */}
            {Array.from({ length: 90 }, (_, i) => (
              <g key={`ap-d-${i}`}>
                <rect x={i * 4} y={29} width={2} height={1} fill="#111532" />
                <rect x={i * 4 + 2} y={30} width={2} height={1} fill="#130d2a" />
                <rect x={i * 4} y={63} width={2} height={1} fill="#0b1322" />
                <rect x={i * 4 + 2} y={64} width={2} height={1} fill="#111532" />
              </g>
            ))}
            {/* Converging restrained violet & electric cyan prism beams */}
            <g shapeRendering="auto">
              <polygon points="158,0 202,0 264,100 96,100" fill="#7c3aed" opacity="0.15" />
              <polygon points="170,0 190,0 226,100 134,100" fill="#22d3ee" opacity="0.1" />
              <polygon points="54,0 78,0 156,100 104,100" fill="#8b5cf6" opacity="0.12" />
              <polygon points="282,0 306,0 256,100 204,100" fill="#06b6d4" opacity="0.12" />
            </g>
            {/* Subtle pixel lightning diamond crest & energy dust */}
            <rect x="179" y="7" width="2" height="8" fill="#67e8f9" opacity="0.65" />
            <rect x="176" y="10" width="8" height="2" fill="#c084fc" opacity="0.55" />
            <rect x="179" y="10" width="2" height="2" fill="#ecfeff" opacity="0.9" />
            {[32, 76, 124, 162, 204, 246, 290, 330].map((sx, idx) => (
              <rect
                key={`aps-${sx}`}
                x={sx}
                y={12 + (idx % 3) * 14}
                width={idx % 3 === 0 ? '2' : '1'}
                height={idx % 3 === 0 ? '2' : '1'}
                fill={idx % 2 === 0 ? '#67e8f9' : '#c084fc'}
                opacity="0.72"
              />
            ))}
            {/* Prism horizon energy line */}
            <rect x="0" y="63" width="360" height="1" fill="#8b5cf6" opacity="0.38" />
            <rect x="110" y="63" width="140" height="1" fill="#38bdf8" opacity="0.58" />
          </svg>

          {/* Subtle rising prism sparks */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {PRISM_SPARKS.map((sp) => (
              <span
                key={`${sp.left}-${sp.delay}`}
                className={`ember-spark-rise absolute rounded-[1px] ${sp.size} ${sp.color}`}
                style={{
                  left: sp.left,
                  bottom: sp.bottom,
                  animationDelay: sp.delay,
                }}
              />
            ))}
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0e1124] via-[#0e1124]/30 to-transparent"
          />

          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pb-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded border border-cyan-400/50 bg-[#140e28]/90 px-1.5 py-0.5 text-[10px] font-black text-cyan-200 whitespace-nowrap">
                  <Zap className="h-3 w-3 text-cyan-300 shrink-0" />
                  잠재력 꿈틀 · 각성 임박
                </span>
                <span className="text-[10.5px] font-semibold tabular-nums text-violet-200/75 whitespace-nowrap">
                  {COMP_LABELS[alert.competition]} {alert.round}R
                </span>
              </div>
              <h3 className="modal-title modal-title--mono mt-1.5 truncate text-base sm:text-lg before:bg-gradient-to-b before:from-violet-400 before:to-cyan-300">
                {alert.playerName}
              </h3>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="modal-close shrink-0 text-violet-200/80 hover:bg-violet-500/20 hover:text-white"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll stagger-in flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3.5">
          {/* Luminous Prism Summary Card */}
          <div className="rounded-lg border border-violet-400/35 bg-gradient-to-br from-[#191134] via-[#101528] to-[#0c1d2c] p-3.5 shadow-[inset_0_1px_0_rgba(165,243,252,0.14)]">
            <div className="min-w-0 space-y-2.5">
              <div className="text-sm sm:text-[15px] font-black text-white leading-snug break-keep">
                {alert.playerName}의 잠재력이 꿈틀대고 있습니다
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-violet-400/25 bg-[#090d18]/88 px-3 py-2">
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="hud-chip border-violet-400/35 bg-violet-500/15 text-violet-200">
                    {alert.mainPosition}
                  </span>
                  <span className="tabular-nums font-extrabold text-slate-200 whitespace-nowrap">
                    현재 OVR {alert.ovr}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <ArrowRight className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span className="rounded border border-cyan-300/50 bg-gradient-to-r from-violet-600/35 via-indigo-600/30 to-cyan-500/30 px-2 py-0.5 text-[11px] font-black text-cyan-100 tabular-nums whitespace-nowrap shadow-[0_0_12px_-3px_rgba(34,211,238,0.45)]">
                    각성 예상 {alert.expectedGainText}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Connected 3-Stage Evolution Track (Stage 2 Active · Stage 3 Sealed) */}
          <div className="rounded-lg border border-violet-400/25 bg-[#090c16]/92 px-3 py-3">
            <div className="relative grid grid-cols-3 items-start">
              {/* Illuminated Emerald -> Violet Rail: Stage 1 -> Stage 2 */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[14px] left-[calc(16.666%+15px)] right-[calc(50%+16px)] h-[2px] bg-gradient-to-r from-emerald-400 via-teal-300 to-violet-400 shadow-[0_0_8px_rgba(56,189,248,0.48)]"
              />
              {/* Unopened Dark Dashed Rail: Stage 2 -> Stage 3 */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[14px] left-[calc(50%+16px)] right-[calc(16.666%+15px)] border-t-2 border-dashed border-slate-700/85"
              />

              {/* Stage 1: Completed (Calm Emerald Check) */}
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="flex h-[28px] w-[28px] items-center justify-center rounded-full border border-emerald-400/70 bg-emerald-950/85 text-emerald-300">
                  <Check className="h-3.5 w-3.5 stroke-[2.6]" />
                </div>
                <span className="mt-1.5 text-[10px] sm:text-[10.5px] font-bold text-emerald-300 whitespace-nowrap">
                  훈련 축적
                </span>
                <span className="text-[9px] font-semibold text-emerald-400/75 whitespace-nowrap">
                  완료
                </span>
              </div>

              {/* Stage 2: Active Violet-Cyan Lightning Core */}
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="awakening-node-pulse-prism flex h-[30px] w-[30px] -mt-[1px] items-center justify-center rounded-full border-2 border-cyan-200/90 bg-gradient-to-br from-violet-500 via-indigo-600 to-cyan-500 text-white">
                  <Zap className="h-4 w-4 fill-cyan-100/35" />
                </div>
                <span className="mt-1.5 text-[10px] sm:text-[10.5px] font-black text-cyan-100 whitespace-nowrap">
                  잠재력 꿈틀
                </span>
                <span className="text-[9px] font-extrabold text-cyan-300 whitespace-nowrap">
                  현재 단계
                </span>
              </div>

              {/* Stage 3: Sealed Flame Silhouette */}
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="flex h-[28px] w-[28px] items-center justify-center rounded-full border border-dashed border-slate-600/85 bg-[#0c111c] text-slate-600">
                  <Flame className="h-3.5 w-3.5" />
                </div>
                <span className="mt-1.5 text-[10px] sm:text-[10.5px] font-bold text-slate-500 whitespace-nowrap">
                  각성 폭발
                </span>
                <span className="text-[9px] font-semibold text-slate-600 whitespace-nowrap">
                  봉인
                </span>
              </div>
            </div>
          </div>

          {/* Decisive Trigger Hint */}
          <div className="rounded-md border border-cyan-400/20 bg-[#090d16]/90 px-3.5 py-2.5 space-y-1.5">
            <div className="hud-title hud-title--mono text-[11px] before:bg-gradient-to-b before:from-violet-400 before:to-cyan-300">
              최종 각성 폭발 조건
            </div>
            <p className="text-xs font-semibold text-slate-200 leading-relaxed break-keep">
              {alert.hintText}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer shrink-0 border-violet-400/25 bg-[#0c101b]">
          <button
            type="button"
            onClick={onDismiss}
            className="btn-awakening-prism px-6 py-2 text-xs"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
