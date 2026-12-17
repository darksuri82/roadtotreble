import { ArrowRight, Check, Flame, X, Zap } from 'lucide-react';
import { useEffect } from 'react';
import { pitchMatchSfx } from '../../engine/pitchMatchSfx';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { AwakeningAlertItem, UserClubProfile } from '../../types/game';
import { PixelPlayerSpriteSvg } from './PixelPlayerSpriteSvg';

interface AwakeningCelebrationModalProps {
  alert: AwakeningAlertItem;
  onDismiss: () => void;
  /** v12.70 his club's kit (only its shape shows in the backlit figure; falls back to a neutral kit) */
  club?: Pick<UserClubProfile, 'primaryColor' | 'secondaryColor'> | null;
}

const COMP_LABELS = {
  league: '리그',
  cup: '자국 컵',
  ucl: 'UCL',
} as const;

const RISING_EMBERS: ReadonlyArray<{
  left: string;
  bottom: string;
  size: string;
  delay: string;
  color: string;
}> = [
  { left: '14%', bottom: '18%', size: 'h-1 w-1', delay: '0s', color: 'bg-rose-300' },
  { left: '28%', bottom: '10%', size: 'h-1.5 w-1.5', delay: '0.7s', color: 'bg-rose-400' },
  { left: '46%', bottom: '14%', size: 'h-1 w-1', delay: '1.2s', color: 'bg-rose-200' },
  { left: '63%', bottom: '12%', size: 'h-1.5 w-1.5', delay: '0.35s', color: 'bg-rose-400' },
  { left: '78%', bottom: '16%', size: 'h-1 w-1', delay: '1.55s', color: 'bg-rose-300' },
  { left: '89%', bottom: '10%', size: 'h-1 w-1', delay: '0.95s', color: 'bg-rose-200' },
];

export function AwakeningCelebrationModal({
  alert,
  onDismiss,
  club = null,
}: AwakeningCelebrationModalProps) {
  useBodyScrollLock(true);
  const isJackpot = alert.ovrGain >= 9;
  // v12.71 the awakening is heard: a swell, then the chord as his silhouette comes up (only if the sound
  // is on and the audio was started by an earlier tap; never on its own)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const id = window.setTimeout(() => pitchMatchSfx.playStinger('awakening', { gain: isJackpot ? 1.15 : 1 }), 160);
    return () => window.clearTimeout(id);
  }, [alert.id, isJackpot]);

  return (
    <div className="modal-backdrop fixed inset-0 z-[74] flex items-center justify-center p-3 sm:p-4">
      <div className="modal-panel modal-awakening-crimson relative flex w-full max-w-md max-h-[90dvh] flex-col overflow-hidden">
        {/* Deep Crimson Climax Hero Stage */}
        <div className="sheen-sweep relative h-[112px] sm:h-[120px] shrink-0 overflow-hidden border-b border-rose-500/30 bg-[#120810]">
          <svg
            viewBox="0 0 360 104"
            preserveAspectRatio="xMidYMid slice"
            shapeRendering="crispEdges"
            className="pixel-crisp h-full w-full"
            aria-hidden="true"
          >
            {/* Deep wine-crimson layered night sky */}
            <rect x="0" y="0" width="360" height="32" fill="#240812" />
            <rect x="0" y="32" width="360" height="36" fill="#170811" />
            <rect x="0" y="68" width="360" height="36" fill="#0d0e18" />
            {/* Crisp 1px ordered dither bands */}
            {Array.from({ length: 90 }, (_, i) => (
              <g key={`ac-d-${i}`}>
                <rect x={i * 4} y={31} width={2} height={1} fill="#170811" />
                <rect x={i * 4 + 2} y={32} width={2} height={1} fill="#240812" />
                <rect x={i * 4} y={67} width={2} height={1} fill="#0d0e18" />
                <rect x={i * 4 + 2} y={68} width={2} height={1} fill="#170811" />
              </g>
            ))}
            {/* Central descending crimson spotlight cone & flank beams */}
            <g shapeRendering="auto">
              <polygon points="154,0 206,0 286,104 74,104" fill="#e11d48" opacity="0.16" />
              <polygon points="168,0 192,0 238,104 122,104" fill="#fb7185" opacity="0.11" />
              <polygon points="40,0 64,0 148,104 94,104" fill="#be123c" opacity="0.12" />
              <polygon points="296,0 320,0 266,104 212,104" fill="#be123c" opacity="0.12" />
            </g>
            {/* Crisp crimson pixel crest & ember flecks */}
            <rect x="178" y="8" width="4" height="4" fill="#fda4af" opacity="0.8" />
            <rect x="179" y="6" width="2" height="8" fill="#f43f5e" opacity="0.55" />
            <rect x="176" y="9" width="8" height="2" fill="#f43f5e" opacity="0.55" />
            {[28, 66, 108, 146, 214, 252, 294, 332].map((ex, idx) => (
              <rect
                key={`em-${ex}`}
                x={ex}
                y={14 + (idx % 3) * 14}
                width={idx % 3 === 0 ? '2' : '1'}
                height={idx % 3 === 0 ? '2' : '1'}
                fill={idx % 2 === 0 ? '#fda4af' : '#f43f5e'}
                opacity="0.72"
              />
            ))}
            {/* Crimson energy horizon line */}
            <rect x="0" y="67" width="360" height="1" fill="#f43f5e" opacity="0.45" />
            <rect x="108" y="67" width="144" height="1" fill="#fda4af" opacity="0.65" />
          </svg>

          {/* Subtle rising ember sparks */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {RISING_EMBERS.map((sp) => (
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
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#120911] via-[#120911]/30 to-transparent"
          />

          {/* v12.70 the awakened player himself, his back to us under the stage light: lit from above, no colour */}
          <div aria-hidden="true" className="pointer-events-none absolute bottom-[38px] right-11 flex w-16 flex-col items-center">
            {/* his own spotlight: a narrow beam from the roof and the pool it makes at his feet */}
            <span
              className="absolute bottom-0.5 left-1/2 h-[96px] w-16 -translate-x-1/2"
              style={{
                clipPath: 'polygon(40% 0, 60% 0, 100% 100%, 0 100%)',
                background: 'linear-gradient(to bottom, rgba(253, 164, 175, 0), rgba(253, 164, 175, 0.2))',
              }}
            />
            <span
              className="absolute -bottom-0.5 left-1/2 h-1.5 w-14 -translate-x-1/2 rounded-[50%]"
              style={{ background: 'radial-gradient(closest-side, rgba(253, 164, 175, 0.42), rgba(253, 164, 175, 0))' }}
            />
            <PixelPlayerSpriteSvg
              playerId={alert.playerId}
              nationalityCode={alert.nationalityCode}
              position={alert.position}
              kitPrimary={club?.primaryColor ?? '#9f1239'}
              kitSecondary={club?.secondaryColor ?? '#f8fafc'}
              action="idle"
              view={4}
              look="backlit"
              scale={1}
              frameMs={240}
              revealDelayMs={260}
              className="pixel-crisp relative block"
            />
          </div>

          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pb-3">
            <div className="min-w-0 pr-16">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded border border-rose-400/55 bg-[#2a0a14]/90 px-1.5 py-0.5 text-[10px] font-black text-rose-100 whitespace-nowrap">
                  <Flame className="h-3 w-3 text-rose-400 shrink-0" />
                  포텐 폭발 · 영구 각성
                </span>
                {isJackpot && (
                  <span className="rounded border border-rose-300/65 bg-rose-600/35 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-rose-100 whitespace-nowrap">
                    초대박 +{alert.ovrGain}
                  </span>
                )}
                <span className="text-[10.5px] font-semibold tabular-nums text-rose-200/75 whitespace-nowrap">
                  {COMP_LABELS[alert.competition]} {alert.round}R
                </span>
              </div>
              <h3 className="modal-title modal-title--crimson mt-1.5 truncate text-base sm:text-lg">
                {alert.playerName}
              </h3>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="modal-close shrink-0 text-rose-200/80 hover:bg-rose-500/20 hover:text-white"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll stagger-in flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3.5">
          {/* Majestic Crimson OVR Breakthrough Stage */}
          <div className="card-awakened-hero relative overflow-hidden rounded-lg p-3.5">
            <div className="relative space-y-2.5">
              <div className="text-[13px] sm:text-sm font-black text-rose-50 leading-snug break-keep">
                {isJackpot
                  ? `${alert.playerName}, 기적의 한계 돌파!`
                  : `${alert.playerName}, 잠재력 완전 개방!`}
              </div>

              {/* Dramatic OVR Jump Centerpiece */}
              <div className="flex items-center justify-between gap-3 rounded-md border border-rose-500/30 bg-[#0b0810]/88 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="hud-chip border-rose-400/35 bg-rose-500/12 text-rose-200">
                      {alert.mainPosition ?? alert.position}
                    </span>
                    <span className="text-[10px] font-extrabold text-rose-300 whitespace-nowrap">
                      영구 각성
                    </span>
                  </div>
                  <div className="text-[10.5px] font-medium text-slate-400 mt-1 break-keep">
                    시즌 종료 · 명예의 전당까지 영구 유지
                  </div>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <span className="text-lg sm:text-xl font-black tabular-nums text-slate-400">
                    {alert.originalOvr}
                  </span>
                  <ArrowRight className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="bg-gradient-to-b from-white via-rose-100 to-rose-300 bg-clip-text text-3xl sm:text-4xl font-black leading-none tabular-nums text-transparent drop-shadow-[0_0_14px_rgba(244,63,94,0.58)]">
                    {alert.newOvr}
                  </span>
                  <span className="rounded border border-rose-300/60 bg-gradient-to-b from-rose-500 to-rose-700 px-2 py-0.5 text-xs font-black tabular-nums text-white shadow-[0_0_12px_-2px_rgba(244,63,94,0.55)] whitespace-nowrap">
                    +{alert.ovrGain}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Connected 3-Stage Evolution Track (Full Crimson Ignition) */}
          <div className="rounded-lg border border-rose-500/25 bg-[#090c14]/92 px-3 py-3">
            <div className="relative grid grid-cols-3 items-start">
              {/* Illuminated Crimson Rail: Stage 1 -> Stage 2 */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[14px] left-[calc(16.666%+15px)] right-[calc(50%+15px)] h-[2px] bg-gradient-to-r from-rose-700 via-rose-500 to-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
              />
              {/* Blazing Crimson Climax Rail: Stage 2 -> Stage 3 */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[14px] left-[calc(50%+15px)] right-[calc(16.666%+16px)] h-[2px] bg-gradient-to-r from-rose-500 via-rose-400 to-rose-200 shadow-[0_0_10px_rgba(251,113,133,0.75)]"
              />

              {/* Stage 1: Completed */}
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="flex h-[28px] w-[28px] items-center justify-center rounded-full border border-rose-400/65 bg-[#2a0c16] text-rose-200">
                  <Check className="h-3.5 w-3.5 stroke-[2.6]" />
                </div>
                <span className="mt-1.5 text-[10px] sm:text-[10.5px] font-bold text-rose-200/85 whitespace-nowrap">
                  훈련 축적
                </span>
                <span className="text-[9px] font-semibold text-rose-300/65 whitespace-nowrap">
                  완료
                </span>
              </div>

              {/* Stage 2: Transcended */}
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="flex h-[28px] w-[28px] items-center justify-center rounded-full border border-rose-400/80 bg-[#3a0d1c] text-rose-100">
                  <Zap className="h-3.5 w-3.5" />
                </div>
                <span className="mt-1.5 text-[10px] sm:text-[10.5px] font-bold text-rose-100/95 whitespace-nowrap">
                  잠재력 꿈틀
                </span>
                <span className="text-[9px] font-semibold text-rose-300/75 whitespace-nowrap">
                  돌파
                </span>
              </div>

              {/* Stage 3: Final Crimson Ignition */}
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="awakening-node-pulse-crimson flex h-[30px] w-[30px] -mt-[1px] items-center justify-center rounded-full border-2 border-rose-200/90 bg-gradient-to-br from-rose-400 via-rose-600 to-rose-900 text-white">
                  <Flame className="h-4 w-4 fill-rose-100/35" />
                </div>
                <span className="mt-1.5 text-[10px] sm:text-[10.5px] font-black text-rose-100 whitespace-nowrap">
                  각성 폭발
                </span>
                <span className="text-[9px] font-extrabold text-rose-300 whitespace-nowrap">
                  완전 개방
                </span>
              </div>
            </div>
          </div>

          {/* Core Stat Deltas */}
          {alert.statDeltas.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="hud-title hud-title--crimson text-xs">
                  핵심 세부 능력치 영구 상승
                </span>
                <span className="text-[10px] font-semibold text-rose-300/80 whitespace-nowrap">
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
                      className="rounded-md border border-rose-500/22 bg-[#130e17] px-3 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold text-rose-300/85 whitespace-nowrap">
                            {d.key}
                          </div>
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {d.label}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-xs font-black text-white">
                            {d.before} →{' '}
                            <span className="text-rose-300">{d.after}</span>
                          </div>
                          <span className="inline-block rounded bg-rose-500/18 px-1 py-px text-[10px] font-black text-rose-200">
                            +{delta}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#090c14]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-rose-700 via-rose-500 to-rose-300"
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
          <div className="rounded-md border border-rose-500/20 bg-[#090c14]/90 px-3.5 py-2.5">
            <p className="text-xs font-medium text-slate-200 leading-relaxed break-keep">
              {alert.reason ??
                `뛰어난 실전 활약 속에 잠재력이 완전히 만개했습니다! 기본 OVR이 영구적으로 ${alert.originalOvr}에서 ${alert.newOvr}(+${alert.ovrGain})로 성장했습니다.`}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer shrink-0 border-rose-500/25 bg-[#0c1019]">
          <button
            type="button"
            onClick={onDismiss}
            className="btn-awakening-crimson px-6 py-2 text-xs"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
