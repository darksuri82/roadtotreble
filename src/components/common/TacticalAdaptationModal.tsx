import { AlertTriangle, Eye, SlidersHorizontal, X } from 'lucide-react';
import { useEffect } from 'react';
import { TACTICS } from '../../engine/tacticEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type {
  ManagerAvatarConfig,
  TacticalAdaptationAlert,
  UserClubProfile,
} from '../../types/game';
import { PixelManagerAvatar } from './PixelManagerAvatar';

interface TacticalAdaptationModalProps {
  alert: TacticalAdaptationAlert;
  managerAvatar?: ManagerAvatarConfig;
  managerName?: string;
  userClub?: UserClubProfile;
  onDismiss: () => void;
  onGoToTactics?: () => void;
}

function PixelTacticalScoutBanner({
  isDanger,
  formation,
  managerAvatar,
  managerName,
  userClub,
}: {
  isDanger: boolean;
  formation: string;
  managerAvatar?: ManagerAvatarConfig;
  managerName?: string;
  userClub?: UserClubProfile;
}) {
  const accent = isDanger ? '#f43f5e' : '#f59e0b';
  const primary = userClub?.primaryColor ?? '#10b981';
  const secondary = userClub?.secondaryColor ?? '#f8fafc';

  return (
    <div className="relative h-32 sm:h-36 w-full overflow-hidden border-b border-slate-800 bg-[#080d16]">
      {/* High-density 360x136 Crisp Pixel-Art Video Analysis / Tactical War Room SVG */}
      <svg
        viewBox="0 0 360 136"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="h-full w-full pixel-crisp"
        aria-hidden="true"
      >
        {/* Layered dark architectural slate wall & floor with 1px dither */}
        <rect x="0" y="0" width="360" height="44" fill="#09101c" />
        <rect x="0" y="44" width="360" height="52" fill="#0e1727" />
        <rect x="0" y="96" width="360" height="40" fill="#080d16" />
        <rect x="0" y="95" width="360" height="1" fill="#1e293b" />
        {Array.from({ length: 90 }, (_, i) => (
          <g key={`ta-d-${i}`}>
            <rect x={i * 4} y={43} width={2} height={1} fill="#0e1727" />
            <rect x={i * 4 + 2} y={44} width={2} height={1} fill="#09101c" />
          </g>
        ))}

        {/* Overhead Recessed Lighting Rail & Soft Volumetric Cone */}
        <rect x="148" y="0" width="64" height="4" fill="#1e293b" />
        <rect x="156" y="4" width="48" height="2" fill={accent} opacity="0.8" />
        <g shapeRendering="auto">
          <polygon points="156,6 204,6 254,102 106,102" fill={accent} opacity="0.06" />
        </g>

        {/* Left Side: Wall-Mounted Illuminated Tactical Pitch Board */}
        <rect x="16" y="16" width="124" height="68" fill="#172234" />
        <rect x="18" y="18" width="120" height="64" fill="#0c2c21" />
        <rect x="18" y="18" width="120" height="2" fill="#10b981" opacity="0.35" />
        {/* Fine pitch markings */}
        <rect x="24" y="24" width="108" height="52" fill="none" stroke="#34d399" strokeWidth="1" opacity="0.4" />
        <rect x="78" y="24" width="1" height="52" fill="#34d399" opacity="0.35" />
        <rect x="71" y="43" width="15" height="14" fill="none" stroke="#34d399" strokeWidth="1" opacity="0.28" />
        {/* Our formation nodes (emerald) */}
        {[
          [32, 49],
          [48, 32],
          [48, 43],
          [48, 55],
          [48, 66],
          [66, 38],
          [66, 50],
          [66, 62],
        ].map(([nx, ny], i) => (
          <g key={`fn-${i}`}>
            <rect x={nx} y={ny} width="4" height="4" fill="#34d399" />
            <rect x={nx + 1} y={ny + 1} width="2" height="2" fill="#d1fae5" />
          </g>
        ))}
        {/* Opponent counter read arrows & markers */}
        {[34, 49, 64].map((ry) => (
          <g key={`ca-${ry}`}>
            <rect x="102" y={ry} width="5" height="5" fill={accent} />
            <rect x="82" y={ry + 2} width="16" height="1" fill={accent} opacity="0.85" />
            <rect x="80" y={ry + 1} width="2" height="3" fill={accent} />
          </g>
        ))}

        {/* Right Side: Dual Scout Video Analytics Monitors */}
        <rect x="220" y="18" width="122" height="60" fill="#172234" />
        <rect x="223" y="21" width="116" height="54" fill="#09111f" />
        <rect x="223" y="21" width="116" height="2" fill={accent} opacity="0.7" />
        {/* Top ticker line */}
        <rect x="229" y="27" width="44" height="3" fill={accent} opacity="0.85" />
        <rect x="279" y="27" width="26" height="3" fill="#334155" />
        <rect x="319" y="27" width="14" height="3" fill={accent} opacity="0.55" />
        {/* Horizontal grid lines */}
        {[38, 48, 58, 68].map((gy) => (
          <rect key={`mg-${gy}`} x="229" y={gy} width="104" height="1" fill="#1e293b" opacity="0.7" />
        ))}
        {/* Exposure trend bar chart */}
        {[
          { x: 234, h: 10, fill: '#38bdf8' },
          { x: 248, h: 14, fill: '#38bdf8' },
          { x: 262, h: 18, fill: '#fbbf24' },
          { x: 276, h: 24, fill: '#f59e0b' },
          { x: 290, h: 30, fill: accent },
          { x: 304, h: 34, fill: accent },
        ].map((b) => (
          <g key={`bar-${b.x}`}>
            <rect x={b.x} y={69 - b.h} width="9" height={b.h} fill={b.fill} opacity="0.88" />
            <rect x={b.x} y={69 - b.h} width="9" height="2" fill="#ffffff" opacity="0.3" />
          </g>
        ))}
        {/* Monitor stand & console desk */}
        <rect x="275" y="78" width="12" height="10" fill="#25344d" />
        <rect x="262" y="88" width="38" height="3" fill="#334155" />

        {/* Foreground Analysis Table Trim */}
        <rect x="0" y="96" width="360" height="3" fill={primary} opacity="0.35" />
        <rect x="20" y="102" width="320" height="4" fill="#141f30" />
      </svg>

      {/* Bottom dark gradient for crisp readability */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1018] via-transparent to-black/35" />

      {/* Pixel Manager Avatar standing in the tactical analysis room */}
      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex flex-col items-center">
        <div className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]">
          <PixelManagerAvatar
            avatar={managerAvatar}
            clubPrimaryColor={primary}
            clubSecondaryColor={secondary}
            size={66}
            expression={isDanger ? 'dizzy_shock' : 'default'}
            pose="default"
          />
        </div>
      </div>

      {/* Top-Left Scene Chip */}
      <div className="absolute top-2.5 left-3 flex items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-black backdrop-blur-sm ${
            isDanger
              ? 'border-rose-400/45 bg-slate-950/85 text-rose-200'
              : 'border-amber-400/45 bg-slate-950/85 text-amber-200'
          }`}
        >
          {isDanger ? (
            <AlertTriangle className="w-3 h-3" />
          ) : (
            <Eye className="w-3 h-3" />
          )}
          전술 분석실 스카우팅 리포트
        </span>
      </div>

      {/* Bottom-Right Formation & Manager Tag */}
      <div className="absolute bottom-2 right-3 flex items-center gap-1.5 text-[10px] font-bold">
        <span className="rounded border border-slate-700/80 bg-slate-950/85 px-1.5 py-0.5 font-mono text-slate-200">
          {formation}
        </span>
        {managerName && (
          <span className="rounded border border-slate-700/80 bg-slate-950/85 px-1.5 py-0.5 text-slate-300 max-w-[7rem] truncate">
            {managerName}
          </span>
        )}
      </div>
    </div>
  );
}

export function TacticalAdaptationModal({
  alert,
  managerAvatar,
  managerName,
  userClub,
  onDismiss,
  onGoToTactics,
}: TacticalAdaptationModalProps) {
  useBodyScrollLock(true);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onDismiss]);

  const isDanger = alert.tier === 'danger';
  const tacticName = TACTICS[alert.repeatedTactic]?.name ?? alert.repeatedTactic;
  const roundLabel =
    typeof alert.triggeredAtRound === 'number'
      ? `${alert.triggeredAtRound}R 파훼 경계 도달`
      : '파훼 경계 도달';
  const headline =
    alert.headline ??
    '상대 감독들이 우리 전술 패턴을 완벽히 읽어냈습니다';
  const detail =
    alert.detail ??
    `최근 ${alert.consecutiveCount}경기 연속 동일 패턴이 노출되어(노출도 ${alert.exposureScore}/100), 다음 경기부터 상대 명장 감독이 프리뷰와 다른 전반 카운터 전술과 정밀 파훼 대응을 가동할 가능성이 높습니다.`;
  const accentBorder = isDanger
    ? 'border-rose-500/40 shadow-2xl'
    : 'border-amber-500/40 shadow-2xl';
  const badgeStyle = isDanger
    ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
    : 'bg-amber-500/15 text-amber-300 border-amber-500/35';
  const barStyle = isDanger
    ? 'bg-gradient-to-r from-amber-500 to-rose-500'
    : 'bg-gradient-to-r from-amber-500 to-amber-300';

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/88 p-3 sm:p-4"
      onClick={onDismiss}
    >
      <div
        className={`modal-panel flex w-full max-w-md max-h-[90dvh] flex-col rounded-2xl border ${accentBorder} bg-[#0b1018] overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pixel-Art Scouting Room Banner */}
        <div className="relative shrink-0">
          <PixelTacticalScoutBanner
            isDanger={isDanger}
            formation={alert.repeatedFormation}
            managerAvatar={managerAvatar}
            managerName={managerName}
            userClub={userClub}
          />
          <button
            type="button"
            onClick={onDismiss}
            className="absolute top-2 right-2 rounded-lg bg-slate-950/75 border border-white/15 p-1.5 text-slate-300 hover:bg-slate-900 hover:text-white transition cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Header Title */}
        <div className="shrink-0 border-b border-white/10 bg-[#111822] px-4 py-3">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${badgeStyle}`}
            >
              전술 파훼 경계 (위험)
            </span>
            <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
              {roundLabel}
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-black text-white mt-1 break-keep">
            {headline}
          </h3>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3.5">
          {/* Repeated pattern card */}
          <div className="rounded-xl border border-white/10 bg-[#111822]/90 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400 font-semibold whitespace-nowrap">
                반복 패턴
              </span>
              <span className="font-bold text-white whitespace-nowrap">
                {alert.repeatedFormation} · {tacticName}
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-semibold whitespace-nowrap">
                  상대 전술 노출도
                </span>
                <span
                  className={`font-black tabular-nums whitespace-nowrap ${
                    isDanger ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {alert.exposureScore} / 100
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barStyle}`}
                  style={{ width: `${Math.min(100, alert.exposureScore)}%` }}
                />
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-300 break-keep">
            {detail}
          </p>

          <div className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400 break-keep">
            포메이션 또는 전술 스타일을 1경기라도 변주하면 노출도가 즉시 해소됩니다.
            (위험 단계 도달 시 1회 표시되며, 전술 변주 후 다시 위험에 진입할 때만 재안내됩니다.)
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-white/10 bg-[#0b1018] px-4 py-3">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 transition whitespace-nowrap cursor-pointer"
          >
            확인
          </button>
          {onGoToTactics && (
            <button
              type="button"
              onClick={() => {
                onDismiss();
                onGoToTactics();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 transition whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              전술 수정하러 가기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
