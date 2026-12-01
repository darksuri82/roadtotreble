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
      <div className="modal-panel relative flex w-full max-w-md max-h-[90dvh] flex-col rounded-2xl border border-amber-400/40 bg-[#0b1018] shadow-2xl overflow-hidden">
        {/* Crisp 360x72 Pixel Breakthrough Spotlight Banner */}
        <div className="relative h-[86px] shrink-0 overflow-hidden border-b border-slate-800 bg-[#080c14]">
          <svg
            viewBox="0 0 360 72"
            preserveAspectRatio="xMidYMid slice"
            shapeRendering="crispEdges"
            className="pixel-crisp h-full w-full"
            aria-hidden="true"
          >
            <rect x="0" y="0" width="360" height="24" fill="#0d0a14" />
            <rect x="0" y="24" width="360" height="24" fill="#1a111d" />
            <rect x="0" y="48" width="360" height="24" fill="#101724" />
            {Array.from({ length: 90 }, (_, i) => (
              <g key={`ac-d-${i}`}>
                <rect x={i * 4} y={23} width={2} height={1} fill="#1a111d" />
                <rect x={i * 4 + 2} y={24} width={2} height={1} fill="#0d0a14" />
              </g>
            ))}
            {/* Twin warm amber/crimson stadium beams */}
            <g shapeRendering="auto">
              <polygon points="48,0 70,0 164,72 96,72" fill="#fb923c" opacity="0.11" />
              <polygon points="290,0 312,0 264,72 196,72" fill="#f43f5e" opacity="0.11" />
            </g>
            {/* Fine ember & star pixels */}
            {[26, 62, 108, 152, 206, 254, 298, 334].map((ex, idx) => (
              <rect
                key={`em-${ex}`}
                x={ex}
                y={10 + (idx % 3) * 12}
                width="2"
                height="2"
                fill={idx % 2 === 0 ? '#fde047' : '#fb923c'}
                opacity="0.72"
              />
            ))}
            <rect x="0" y="47" width="360" height="1" fill="#fb923c" opacity="0.45" />
          </svg>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1018] via-[#0b1018]/35 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-slate-950/85 text-amber-300">
                <Flame className="w-4.5 h-4.5 fill-orange-400/35 text-amber-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md border border-amber-400/45 bg-slate-950/85 px-2 py-0.5 text-[10px] font-black text-amber-200 whitespace-nowrap">
                    포텐 폭발 · 영구 각성
                  </span>
                  {isJackpot && (
                    <span className="rounded-md border border-rose-400/50 bg-rose-500/20 px-1.5 py-0.5 text-[9.5px] font-black text-rose-200 whitespace-nowrap">
                      초대박 +{alert.ovrGain}
                    </span>
                  )}
                  <span className="text-[10.5px] font-semibold text-slate-300 whitespace-nowrap">
                    {COMP_LABELS[alert.competition]} {alert.round}R
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white truncate mt-0.5">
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
          {/* Clean OVR Breakthrough Card */}
          <div className="relative overflow-hidden rounded-xl border border-amber-400/30 bg-[#101622] p-3.5">
            <div className="relative space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs sm:text-[13.5px] font-black text-amber-100 leading-snug break-keep">
                  {isJackpot
                    ? `${alert.playerName}, 기적의 한계 돌파!`
                    : `${alert.playerName}, 잠재력 완전 개방!`}
                </div>
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-500/12 text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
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
                      className="rounded-xl border border-slate-800 bg-[#0e1521] px-3 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[9.5px] font-extrabold text-amber-300/85 whitespace-nowrap">
                            {d.key}
                          </div>
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {d.label}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-xs font-black text-white">
                            {d.before} →{' '}
                            <span className="text-amber-300">{d.after}</span>
                          </div>
                          <span className="inline-block rounded bg-amber-500/15 border border-amber-400/35 px-1 py-px text-[9.5px] font-black text-amber-300">
                            +{delta}
                          </span>
                        </div>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400"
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
          <div className="rounded-xl border border-slate-800 border-l-2 border-l-amber-400 bg-[#0e1521] px-3.5 py-2.5">
            <p className="text-xs font-medium text-slate-200 leading-relaxed break-keep">
              {alert.reason ??
                `뛰어난 실전 활약 속에 잠재력이 완전히 만개했습니다! 기본 OVR이 영구적으로 ${alert.originalOvr}에서 ${alert.newOvr}(+${alert.ovrGain})로 성장했습니다.`}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-end border-t border-slate-800 bg-[#0e1521] px-4 py-3">
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 transition whitespace-nowrap cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5" />
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
